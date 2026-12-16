import {readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';

export function localSettings(administrative = false) {
  const source = readFileSync(new URL('../.env', import.meta.url), 'utf8');
  const settings = parseEnv(administrative ? source :
    source.replace(/^[\t ]*(?:export[\t ]+)?POSTGRES_ADMIN_PASSWORD[\t ]*=.*$/gm, ''));
  const {POSTGRES_HOST = '127.0.0.1', POSTGRES_PORT = '5432', POSTGRES_DATABASE = 'judoquiz',
    POSTGRES_SCHEMA = 'public', API_PORT = '3001', FRONTEND_ORIGIN = 'http://localhost:5173'} = settings;
  if (!['127.0.0.1','localhost'].includes(POSTGRES_HOST)||!/^\d+$/.test(POSTGRES_PORT)) throw Error('Destino local inválido.');
  if (POSTGRES_SCHEMA !== 'public') throw new Error('O schema das migrations é public.');
  return {settings, host: POSTGRES_HOST, port: POSTGRES_PORT, database: POSTGRES_DATABASE, API_PORT, FRONTEND_ORIGIN};
}

export function connectionUrl(local: ReturnType<typeof localSettings>, user: string, secret: string | undefined) {
  if (!secret) throw new Error('Preencha a credencial local indicada no README.');
  const url = new URL(`postgresql://${local.host}:${local.port}`);
  url.username = encodeURIComponent(user);
  url.password = encodeURIComponent(secret);
  url.pathname = '/' + encodeURIComponent(local.database);
  return url.href;
}

export function applicationUrl(local: ReturnType<typeof localSettings>) {
  return connectionUrl(local, local.settings.JUDOQUIZ_APP_USER ?? 'judoquiz_app', local.settings.JUDOQUIZ_APP_PASSWORD);
}
