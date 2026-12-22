import {createHash, randomBytes} from 'node:crypto';
import {hash, verify} from '@node-rs/argon2';
import {Router} from 'express';
import type {Request, RequestHandler} from 'express';
import {rateLimit} from 'express-rate-limit';
import type {Pool} from 'pg';
import type {Account} from '../src/domain';
import {transaction} from './db';
import {email, HttpError, object, password, username} from './validation';

import {audit,closeOpen,check} from './classes';
export type Delivery=(address:string,code:string)=>Promise<void>;
const fields = 'id, username, email, role, grade_id as "gradeId", score, photo';
const sessionHash = (token: string) => createHash('sha256').update(token).digest('hex');
const invalidLogin = () => new HttpError(401, 'Usuário ou senha incorretos.');
const sensitive = () => rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'},
});

function tokenHash(req: Request) {
  const token = /^Bearer ([a-f0-9]{64})$/i.exec(req.get('Authorization') ?? '')?.[1];
  if (!token) throw new HttpError(401, 'Entre na sua conta para continuar.');
  return sessionHash(token);
}

export function authenticate(pool: Pool): RequestHandler {
  return async (req, res, next) => {
    const {rows} = await pool.query<Account>(
      `select ${fields} from public.judoquiz_accounts where not suspended and id = (
         select account_id from public.judoquiz_sessions where token_hash = $1 and expires_at > now()
       )`, [tokenHash(req)]);
    if (!rows[0]) throw new HttpError(401, 'Sessão expirada. Entre novamente.');
    res.locals.account = rows[0];
    next();
  };
}

export function accountRoutes(pool: Pool,deliver?:Delivery) {
  const routes = Router();
  const auth = authenticate(pool);
  const currentHash = async (id: string, currentPassword: unknown) => {
    const {rows} = await pool.query<{password_hash: string}>(
      'select password_hash from public.judoquiz_accounts where id = $1', [id]);
    if (!rows[0] || !await verify(rows[0].password_hash, password(currentPassword))) {
      throw new HttpError(403, 'Senha atual incorreta.');
    }
    return rows[0].password_hash;
  };

  routes.post('/recover',sensitive(),async(req,res)=>{
    const address=email(object(req.body,['email']).email);
    if(!deliver)throw new HttpError(503,'Envio de e-mail ainda não configurado.');
    const code=randomBytes(32).toString('hex');
    const r=await pool.query(`insert into jq_reset select id,$1,now()+interval '30 minutes' from judoquiz_accounts where email=$2 and not suspended
      on conflict(account_id) do update set digest=$1,expires=excluded.expires`,[sessionHash(code),address]);
    if(r.rowCount){
      try { await deliver(address,code); }
      catch {
        // A failed request must never invalidate a newer successful request.
        await pool.query('delete from jq_reset where digest=$1',[sessionHash(code)]);
        console.error('Falha ao entregar e-mail de recuperação.');
      }
    }
    res.sendStatus(204);
  });
  routes.post('/reset',sensitive(),async(req,res)=>{
    const b=object(req.body,['code','password']);
    check(typeof b.code==='string');
    const digest=sessionHash(b.code);
    const secret=await hash(password(b.password));
    await transaction(pool,async db=>{
      const {rows:[r]}=await db.query('delete from jq_reset where digest=$1 and expires>now() returning account_id',[digest]);
      check(r,'Código inválido ou vencido.');
      await db.query('update judoquiz_accounts set password_hash=$1 where id=$2',[secret,r.account_id]);
      await db.query('delete from judoquiz_sessions where account_id=$1',[r.account_id]);
      await audit(db,r.account_id,'Redefiniu senha');
    });
    res.sendStatus(204);
  });
  routes.post('/accounts', sensitive(), async (req, res) => {
    const body = object(req.body, ['username', 'email', 'password']);
    const name = username(body.username);
    const address = email(body.email);
    const {rows} = await pool.query<Account>(
      `insert into public.judoquiz_accounts (username, email, password_hash) values ($1, $2, $3) returning ${fields}`,
      [name, address, await hash(password(body.password))]);
    res.status(201).json(rows[0]);
  });

  // A missing account still incurs the same Argon2 work as a bad password.
  const dummyHash = hash(randomBytes(32));
  routes.post('/sessions', sensitive(), async (req, res) => {
    const body = object(req.body, ['username', 'password']);
    const name = username(body.username);
    const secret = password(body.password);
    const {rows: [account]} = await pool.query<{id: string; password_hash: string}>(
      'select id, password_hash from public.judoquiz_accounts where username = $1 and not suspended', [name]);
    if (!await verify(account?.password_hash ?? await dummyHash, secret) || !account) throw invalidLogin();
    const token = randomBytes(32).toString('hex');
    const profile = await transaction(pool, async db => {
      const {rows: [current]} = await db.query<Account>(
        `select ${fields} from public.judoquiz_accounts where id = $1 and not suspended and password_hash = $2 for update`,
        [account.id, account.password_hash]);
      if (!current) throw invalidLogin();
      await db.query('delete from public.judoquiz_sessions where account_id = $1 and expires_at <= now()', [current.id]);
      await db.query(
        "insert into public.judoquiz_sessions values ($1, $2, now() + interval '7 days')", [sessionHash(token), current.id]);
      return current;
    });
    res.json({token, account: profile});
  });

  routes.delete('/sessions/current', async (req, res) => {
    await pool.query('delete from public.judoquiz_sessions where token_hash = $1', [tokenHash(req)]);
    res.sendStatus(204);
  });

  routes.get('/me', auth, (_req, res) => { res.json(res.locals.account); });

  routes.patch('/me', auth, sensitive(), async (req, res) => {
    const body = object(req.body, ['username', 'email', 'password', 'currentPassword']);
    const {id} = res.locals.account as Account;
    const name = body.username === undefined ? null : username(body.username);
    const address = body.email === undefined ? null : email(body.email);
    const secret = body.password === undefined ? null : password(body.password);
    if (name === null && address === null && secret === null) throw new HttpError(400, 'Informe o que deseja alterar.');
    const previous = await currentHash(id, body.currentPassword);
    const next = secret === null ? null : await hash(secret);
    const updated = await transaction(pool, async db => {
      const {rows: [account]} = await db.query<Account>(
        `update public.judoquiz_accounts set username = coalesce($1, username), email = coalesce($2, email),
         password_hash = coalesce($3, password_hash) where id = $4 and password_hash = $5 returning ${fields}`,
        [name, address, next, id, previous]);
      if (!account) throw new HttpError(409, 'A conta mudou. Tente novamente.');
      if(next||address)await db.query('delete from jq_reset where account_id=$1',[id]);
      if (next) await db.query('delete from public.judoquiz_sessions where account_id = $1 and token_hash <> $2',
        [id, tokenHash(req)]);
      return account;
    });
    res.json(updated);
  });

  routes.delete('/me', auth, sensitive(), async (req, res) => {
    const {currentPassword,owned} = object(req.body, ['currentPassword','owned']);
    const {id} = res.locals.account as Account;
    const previous = await currentHash(id, currentPassword);
    await transaction(pool,async db=>{
      await db.query('select id from judoquiz_accounts where id=$1 for update',[id]);
      const {rows}=await db.query('select id from jq_classes where owner=$1 order by id for update',[id]);
      check(JSON.stringify(rows.map(r=>r.id))===JSON.stringify(Array.isArray(owned)?owned.sort():[]),'Confira novamente as turmas afetadas.');
      for(const row of rows)await closeOpen(db,row.id);
      await audit(db,id,'Excluiu conta');
      const result=await db.query('delete from public.judoquiz_accounts where id=$1 and password_hash=$2',[id,previous]);
      check(result.rowCount,'A conta mudou. Tente novamente.');
    });
    res.sendStatus(204);
  });

  routes.get('/admin/accounts', auth, async (_req, res) => {
    if (res.locals.account.role !== 'admin') throw new HttpError(403, 'Acesso restrito a administradores.');
    const {rows} = await pool.query<Account>(`select id,username,email,role from public.judoquiz_accounts order by username`);
    res.json(rows);
  });
  return routes;
}
