import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {applicationUrl, localSettings} from './local-env';

try {
  const local = localSettings();
  const env = {...process.env, LOCAL_ONLY:"1", DATABASE_URL: applicationUrl(local), API_PORT: local.API_PORT, FRONTEND_ORIGIN: local.FRONTEND_ORIGIN};
  for (const name of ['POSTGRES_ADMIN_PASSWORD', 'JUDOQUIZ_APP_PASSWORD', 'JUDOQUIZ_MIGRATION_PASSWORD', 'PGPASSWORD', 'NODE_OPTIONS']) {
    delete (env as NodeJS.ProcessEnv)[name];
  }
  const child = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(new URL('./start.ts', import.meta.url))],
    {env, stdio: 'inherit'});
  child.on('exit', code => { process.exitCode = code ?? 0; });
  child.on('error', () => { console.error('Não foi possível executar a API.'); process.exitCode = 1; });
} catch {
  console.error('Verifique os parâmetros locais e JUDOQUIZ_APP_PASSWORD no .env.');
  process.exitCode = 1;
}
