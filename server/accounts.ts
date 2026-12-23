import {createHash, randomBytes} from 'node:crypto';
import {hash, verify} from '@node-rs/argon2';
import {Router} from 'express';
import type {Request, RequestHandler} from 'express';
import {rateLimit} from 'express-rate-limit';
import type {Pool,PoolClient} from 'pg';
import type {Account} from '../src/domain';
import {transaction} from './db';
import {email, HttpError, object, password, username} from './validation';
import {accountLimit,pageOffset,pageSize,requestIpKey} from './limits';

import {audit,closeOpen,check} from './classes';
export type Delivery=(address:string,code:string,purpose?:'recover'|'verify')=>Promise<void>;
export const sessionHours=(role:Account['role'])=>role==='admin'?1:8;
const fields = 'id, username, email, role, grade_id as "gradeId", score, photo, email_verified_at is not null as "emailVerified", pending_email as "pendingEmail"';
const sessionHash = (token: string) => createHash('sha256').update(token).digest('hex');
const invalidLogin = () => new HttpError(401, 'Usuário ou senha incorretos.');
const sensitive = () => rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator:requestIpKey,
  message: {error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'},
});

const identityLimit=(key:(req:Request,res:import('express').Response)=>string,limit=5)=>rateLimit({
  windowMs:15*60_000,limit,standardHeaders:'draft-8',legacyHeaders:false,
  keyGenerator:(req,res)=>sessionHash(key(req,res).trim().toLowerCase()),
  message:{error:'Muitas tentativas. Aguarde alguns minutos e tente novamente.'}
});
const bodyKey=(key:string)=>(req:Request)=>typeof req.body?.[key]==='string'?req.body[key]:'';
const codeDigest=(code:unknown)=>{
  check(typeof code==='string'&&/^[a-f0-9]{64}$/i.test(code),'Código inválido ou vencido.');
  return sessionHash(code);
};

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

// Lock the live identity before an operation protected by revocation. The session
// row is checked afterwards so a completed logout cannot authorize a queued action.
export async function reauthorize(db:PoolClient,req:Request,id:string,{admin=false,lock='share'}:{admin?:boolean;lock?:'share'|'update'|'none'}={}){
  const {rows:[account]}=await db.query<Account>(`select ${fields} from public.judoquiz_accounts
    where id=$1 and not suspended ${lock==='none'?'':lock==='update'?'for update':'for share'}`,[id]);
  if(!account)throw new HttpError(401,'Sessão expirada. Entre novamente.');
  const session=await db.query(`select 1 from public.judoquiz_sessions where account_id=$1 and token_hash=$2
    and expires_at>clock_timestamp()`,[id,tokenHash(req)]);
  if(!session.rowCount)throw new HttpError(401,'Sessão expirada. Entre novamente.');
  if(admin&&account.role!=='admin')throw new HttpError(403,'Acesso restrito a administradores.');
  return account;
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

  let pendingDeliveries=0;
  routes.post('/recover',sensitive(),identityLimit(bodyKey('email')),(req,res)=>{
    const address=email(object(req.body,['email']).email);
    if(!deliver)throw new HttpError(503,'Envio de e-mail ainda não configurado.');
    if(pendingDeliveries>=20)throw new HttpError(503,'Tente novamente em alguns minutos.');
    pendingDeliveries++;
    // Accept requests uniformly, before account lookup or external transport.
    res.sendStatus(204);
    void (async()=>{
      const code=randomBytes(32).toString('hex'),digest=sessionHash(code);
      let issued=false;
      try{
        issued=await transaction(pool,async db=>{
          const {rows:[account]}=await db.query(`select id from judoquiz_accounts where email=$1 and not suspended
            and email_verified_at is not null and pending_email is null for update`,[address]);
          if(!account)return false;
          await db.query(`insert into jq_reset values($1,$2,now()+interval '30 minutes')
            on conflict(account_id) do update set digest=excluded.digest,expires=excluded.expires`,[account.id,digest]);
          return true;
        });
        if(issued)await deliver(address,code,'recover');
      }catch{
        if(issued)try{await pool.query('delete from jq_reset where digest=$1',[digest]);}
        catch{console.error('Falha ao invalidar código de recuperação.');}
        console.error('Falha ao entregar e-mail de recuperação.');
      }finally{pendingDeliveries--;}
    })();
  });
  routes.post('/reset',sensitive(),async(req,res)=>{
    const b=object(req.body,['code','password']);
    const digest=codeDigest(b.code);
    const secret=await hash(password(b.password));
    await transaction(pool,async db=>{
      const {rows:[r]}=await db.query('select account_id from jq_reset where digest=$1',[digest]);
      check(r,'Código inválido ou vencido.');
      const eligible=await db.query(`select 1 from judoquiz_accounts where id=$1 and not suspended
        and email_verified_at is not null and pending_email is null for update`,[r.account_id]);
      check(eligible.rowCount,'Código inválido ou vencido.');
      check((await db.query('delete from jq_reset where account_id=$1 and digest=$2 and expires>clock_timestamp()',[r.account_id,digest])).rowCount,'Código inválido ou vencido.');
      await db.query('update judoquiz_accounts set password_hash=$1 where id=$2',[secret,r.account_id]);
      await db.query('delete from jq_email_verify where account_id=$1',[r.account_id]);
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
  routes.post('/sessions', sensitive(), identityLimit(bodyKey('username'),10), async (req, res) => {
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
        "insert into public.judoquiz_sessions values ($1, $2, now() + $3 * interval '1 hour')", [sessionHash(token), current.id,sessionHours(current.role)]);
      return current;
    });
    res.json({token, account: profile});
  });

  routes.delete('/sessions/current', async (req, res) => {
    const digest=tokenHash(req);
    await transaction(pool,async db=>{
      const {rows:[session]}=await db.query('select account_id from public.judoquiz_sessions where token_hash=$1',[digest]);
      if(!session)return;
      await db.query('select id from public.judoquiz_accounts where id=$1 for update',[session.account_id]);
      await db.query('delete from public.judoquiz_sessions where token_hash = $1',[digest]);
    });
    res.sendStatus(204);
  });

  routes.get('/me', auth, (_req, res) => { res.json(res.locals.account); });

  routes.post('/email/verification',auth,sensitive(),identityLimit((_,res)=>res.locals.account.id),
    identityLimit((_,res)=>res.locals.account.pendingEmail??res.locals.account.email),async(req,res)=>{
    if(!deliver)throw new HttpError(503,'Envio de e-mail ainda não configurado.');
    if(pendingDeliveries>=20)throw new HttpError(503,'Tente novamente em alguns minutos.');
    pendingDeliveries++;
    const code=randomBytes(32).toString('hex'),digest=sessionHash(code);
    try{
      const address=await transaction(pool,async db=>{
        const account=await reauthorize(db,req,res.locals.account.id,{lock:'update'});
        check(!account.emailVerified||account.pendingEmail,'Este e-mail já está confirmado.');
        const address=account.pendingEmail??account.email;
        check(address===(res.locals.account.pendingEmail??res.locals.account.email),'O endereço mudou. Tente novamente.');
        await db.query(`insert into jq_email_verify values($1,$2,$3,now()+interval '30 minutes')
          on conflict(account_id) do update set digest=excluded.digest,address=excluded.address,expires=excluded.expires`,[account.id,digest,address]);
        return address;
      });
      try{await deliver(address,code,'verify')}
      catch{
        await pool.query('delete from jq_email_verify where digest=$1',[digest]);
        throw new HttpError(503,'Não foi possível enviar o código. Tente novamente.');
      }
      res.sendStatus(204);
    }finally{pendingDeliveries--;}
  });

  routes.post('/email/confirm',auth,sensitive(),async(req,res)=>{
    const digest=codeDigest(object(req.body,['code']).code);
    const confirmed=await transaction(pool,async db=>{
      const account=await reauthorize(db,req,res.locals.account.id,{lock:'update'});
      const address=account.pendingEmail??account.email;
      check((await db.query(`delete from jq_email_verify where account_id=$1 and digest=$2 and address=$3 and expires>clock_timestamp()`,[account.id,digest,address])).rowCount,'Código inválido ou vencido.');
      const {rows:[updated]}=await db.query<Account>(`update judoquiz_accounts set email=$1,email_verified_at=now(),pending_email=null where id=$2 returning ${fields}`,[address,account.id]);
      await db.query('delete from jq_reset where account_id=$1',[account.id]);
      if(account.pendingEmail)await db.query('delete from judoquiz_sessions where account_id=$1 and token_hash<>$2',[account.id,tokenHash(req)]);
      await audit(db,account.id,'Confirmou e-mail');
      return updated;
    });
    res.json(confirmed);
  });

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
      await reauthorize(db,req,id,{lock:'update'});
      const {rows: [account]} = await db.query<Account>(
        `update public.judoquiz_accounts set username = coalesce($1, username),
         pending_email=case when $2::text is null then pending_email when $2=email then null else $2 end,
         password_hash = coalesce($3, password_hash) where id = $4 and password_hash = $5 returning ${fields}`,
        [name, address, next, id, previous]);
      if (!account) throw new HttpError(409, 'A conta mudou. Tente novamente.');
      if(next||address){
        await db.query('delete from jq_reset where account_id=$1',[id]);
        await db.query('delete from jq_email_verify where account_id=$1',[id]);
      }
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
      await db.query('select id from jq_classes where owner=$1 order by id for update',[id]);
      await reauthorize(db,req,id,{lock:'update'});
      const {rows}=await db.query('select id from jq_classes where owner=$1 order by id',[id]);
      check(JSON.stringify(rows.map(r=>r.id))===JSON.stringify(Array.isArray(owned)?owned.sort():[]),'Confira novamente as turmas afetadas.');
      for(const row of rows)await closeOpen(db,row.id);
      await audit(db,id,'Excluiu conta');
      const result=await db.query('delete from public.judoquiz_accounts where id=$1 and password_hash=$2',[id,previous]);
      check(result.rowCount,'A conta mudou. Tente novamente.');
    });
    res.sendStatus(204);
  });

  routes.get('/admin/accounts', auth, accountLimit(60), async (req, res) => {
    if (res.locals.account.role !== 'admin') throw new HttpError(403, 'Acesso restrito a administradores.');
    const rows=await transaction(pool,async db=>{
      await reauthorize(db,req,res.locals.account.id,{admin:true});
      return (await db.query<Account>(`select id,username,email,role from public.judoquiz_accounts order by username,id limit $1 offset $2`,[pageSize,pageOffset(req.query.offset)])).rows;
    });
    res.json(rows);
  });
  return routes;
}
