import {pbkdf2Sync, createHash, createHmac, randomBytes} from 'node:crypto';
import {readFileSync, writeFileSync, readdirSync} from 'node:fs';
import pg from 'pg';
import {connect, transaction} from './db';
import {applicationUrl, connectionUrl, localSettings} from './local-env';
import {username} from './validation';

import {remote, production, developmentUrl, productionUrl, verifyTarget} from './target';
const migrationRole = 'judoquiz_migrator';
const credentials = new URL('../.env.migrations', import.meta.url);

function migrationPassword(create = false) {
  if (create) {
    try { writeFileSync(credentials, randomBytes(32).toString('hex') + '\n', {flag: 'wx', mode: 0o600}); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
  }
  const secret = readFileSync(credentials, 'utf8').trim();
  if (!/^[a-f0-9]{64}$/.test(secret)) throw new Error('Credencial de migration inválida.');
  return secret;
}

function scramVerifier(secret: string) {
  // A SCRAM verifier keeps the generated password out of administrative SQL.
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(secret, salt, 4096, 32, 'sha256');
  const clientKey = createHmac('sha256', salted).update('Client Key').digest();
  const storedKey = createHash('sha256').update(clientKey).digest('base64');
  const serverKey = createHmac('sha256', salted).update('Server Key').digest('base64');
  return `SCRAM-SHA-256$4096:${salt.toString('base64')}$${storedKey}:${serverKey}`;
}

const [command, argument] = process.argv.slice(2).filter(value => value !== '--neon-dev' && value !== '--neon-production');
try {
  if((remote || production) && !['migrate','check','promote'].includes(command)) throw Error();
  const local = remote || production ? undefined : localSettings(command === 'bootstrap');
  if (local?.settings.JUDOQUIZ_APP_USER !== undefined && local?.settings.JUDOQUIZ_APP_USER !== 'judoquiz_app') {
    throw new Error('As migrations concedem acesso a judoquiz_app.');
  }
  if (command === 'bootstrap' && local) {
    const pool = connect(connectionUrl(local, local?.settings.POSTGRES_ADMIN_USER ?? 'postgres', local?.settings.POSTGRES_ADMIN_PASSWORD));
    try {
      await transaction(pool, async db => {
        await db.query('select pg_advisory_xact_lock(604172, 0)');
        const role = await db.query('select 1 from pg_roles where rolname = $1', [migrationRole]);
        if (!role.rowCount) {
          const verifier = scramVerifier(migrationPassword(true));
          await db.query(`create role ${migrationRole} login password ${pg.escapeLiteral(verifier)}`);
        }
        await db.query(`grant connect on database ${pg.escapeIdentifier(local.database)} to ${migrationRole}`);
        await db.query(`grant usage, create on schema public to ${migrationRole}`);
      });
      console.log('Conta de migrations provisionada.');
    } finally { await pool.end(); }
  } else if (command === 'migrate' || command === 'promote') {
    const pool = connect(production ? productionUrl(true) : remote ? developmentUrl(true) : connectionUrl(local!, migrationRole, migrationPassword()));
    try {
      await transaction(pool, async db => {
        await verifyTarget(db,true);
        await db.query('select pg_advisory_xact_lock(604172, 1)');
        if(remote && !(await db.query("select 1 from public.judoquiz_migrations where name='001_accounts_and_attempts.sql'")).rowCount) throw Error();
        if (command === 'promote') {
          await db.query('lock table public.judoquiz_accounts in share row exclusive mode');
          const updated = await db.query(`update public.judoquiz_accounts set role = 'admin'
            where username = $1 and not exists (select 1 from public.judoquiz_accounts where role = 'admin') returning id`,
            [username(argument)]);
          if (!updated.rowCount) throw new Error('Conta inexistente ou administrador já cadastrado.');
          await db.query('delete from public.judoquiz_sessions where account_id=$1',[updated.rows[0].id]);
          return;
        }
        await db.query('create table if not exists public.judoquiz_migrations (name text primary key)');
        const {rows} = await db.query<{name: string}>('select name from public.judoquiz_migrations');
        const dir = new URL('./migrations/', import.meta.url);
        for (const name of readdirSync(dir).filter(name => /^\d+_.*\.sql$/.test(name)).sort()) {
          if (rows.some(row => row.name === name)) continue;
          console.log(name);
          await db.query(readFileSync(new URL(name, dir), 'utf8'));
          await db.query('insert into public.judoquiz_migrations values ($1)', [name]);
        }
      });
      console.log(command === 'migrate' ? 'Migrations aplicadas.' : 'Primeiro administrador promovido.');
    } finally { await pool.end(); }
  } else if (command === 'check') {
    const pool = connect(production ? productionUrl() : remote ? developmentUrl() : applicationUrl(local!));
    try {
      await verifyTarget(pool);
      const {rows: [version]} = await pool.query('show server_version');
      const {rows: [identity]} = await pool.query(
        "select current_user, current_database(), current_schema(), has_schema_privilege(current_user, 'public', 'CREATE') as schema_create");
      if (identity.current_user !== 'judoquiz_app' || identity.current_schema !== 'public' || identity.schema_create) {
        throw new Error('Identidade ou privilégios da conexão da aplicação inesperados.');
      }
      console.log({...version, ...identity});
    } finally { await pool.end(); }
  } else {
    throw new Error('Comando desconhecido.');
  }
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code;
  console.error(`Falha em ${command ?? 'comando'}.`, code && /^[A-Z0-9_]{2,20}$/.test(code) ? `Código: ${code}.` : '',
    'Verifique o ambiente, as credenciais e a existência da conta, conforme o README.');
  process.exitCode = 1;
}
