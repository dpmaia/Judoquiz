import {readFileSync} from 'node:fs';
import type {Pool,PoolClient} from 'pg';
import {applicationUrl,localSettings} from './local-env';

export const remote = process.argv.includes('--neon-dev');
export const branch = 'br-nameless-water-becqh7xf';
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
export const testUrl=()=>remote?developmentUrl():applicationUrl(localSettings());
export async function verifyTarget(db:Pool|PoolClient,migrate=false) {
  const {rows:[r]}=await db.query(`select current_setting('neon.branch_id',true) branch,
    current_database() db,current_user usr,current_schema() ns,
    has_schema_privilege(current_user,'public','CREATE') ddl`);
  if ((remote ? r.branch!==branch : !!r.branch) || r.db!=='judoquiz' ||
      r.ns!=='public'||r.usr!==(migrate?'judoquiz_migrator':'judoquiz_app')||r.ddl!==migrate)
    throw Error('Destino ou privilégios inesperados');
}
