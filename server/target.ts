import {readFileSync} from 'node:fs';
import type {Pool,PoolClient} from 'pg';
import {applicationUrl,localSettings} from './local-env';

export const remote = process.argv.includes('--neon-dev');
export const production = process.argv.includes('--neon-production');
export const branch = 'br-nameless-water-becqh7xf';
if (remote && production) throw Error('Escolha somente um ambiente Neon.');

export function productionBranch(env: NodeJS.ProcessEnv = process.env) {
  const id = env.NEON_PRODUCTION_BRANCH_ID;
  if (!id || !/^br-[a-z0-9-]+$/.test(id) || id === branch)
    throw Error('Identifique uma branch Neon de produção distinta da branch de desenvolvimento.');
  return id;
}

export function productionUrl(migrate = false, env: NodeJS.ProcessEnv = process.env) {
  productionBranch(env);
  const source = migrate ? env.MIGRATION_DATABASE_URL : env.DATABASE_URL;
  if (!source || !URL.canParse(source)) throw Error('Conexão Neon de produção inválida.');
  const url = new URL(source);
  url.hostname = url.hostname.replace('-pooler.', '.');
  if (!['postgresql:', 'postgres:'].includes(url.protocol) ||
      !/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname) ||
      url.pathname !== '/judoquiz' || !url.password ||
      (url.port && url.port !== '5432') || url.hash ||
      url.username !== (migrate ? 'judoquiz_migrator' : 'judoquiz_app'))
    throw Error('Destino Neon de produção inválido.');
  url.search = '?sslmode=verify-full';
  return url.href;
}
export function developmentUrl(migrate=false) {
  const source = readFileSync(new URL('../.env.v1-'+(migrate?'migrate':'app'),import.meta.url),'utf8').trim();
  if(!URL.canParse(source))throw Error('Conexão de desenvolvimento inválida.');
  const url = new URL(source);
  url.hostname=url.hostname.replace('-pooler.', '.');
  if (!['postgresql:','postgres:'].includes(url.protocol) ||
      !/^ep-sweet-art-begwilqq\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname) ||
      url.pathname !== '/judoquiz' || !url.password || url.username !== (migrate?'judoquiz_migrator':'judoquiz_app'))
    throw Error('Destino Neon inválido');
  url.search='?sslmode=verify-full';
  return url.href;
}
export function testUrl() {
  if (production) throw Error('Os testes de integração devem usar um ambiente de teste.');
  return remote ? developmentUrl() : applicationUrl(localSettings());
}
export async function verifyTarget(db:Pool|PoolClient,migrate=false) {
  const {rows:[r]}=await db.query(`select current_setting('neon.branch_id',true) branch,
    current_database() db,current_user usr,current_schema() ns,
    has_schema_privilege(current_user,'public','CREATE') ddl`);
  const expectedBranch = production ? productionBranch() : remote ? branch : undefined;
  if ((expectedBranch ? r.branch!==expectedBranch : !!r.branch) || r.db!=='judoquiz' ||
      r.ns!=='public'||r.usr!==(migrate?'judoquiz_migrator':'judoquiz_app')||r.ddl!==migrate)
    throw Error('Destino ou privilégios inesperados');
  if (production) {
    const {rows:[role]} = await db.query(`select rolsuper or rolcreaterole or rolcreatedb or
      rolreplication or rolbypassrls or
      exists(select 1 from pg_roles where rolname='neon_superuser' and pg_has_role(current_user,oid,'MEMBER')) as privileged
      from pg_roles where rolname=current_user`);
    if (!role || role.privileged) throw Error('O papel Neon de produção possui privilégios excessivos.');
  }
}
