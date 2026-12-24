// @vitest-environment node
import {expect, it, vi} from 'vitest';
import type {Pool} from 'pg';
import {branch, productionBranch, productionUrl,renderClientIpHeader} from './target';

const env = {
  NEON_PRODUCTION_BRANCH_ID: 'br-example-production-123',
  DATABASE_URL: 'postgresql://judoquiz_app:example@ep-example-pooler.us-east-1.aws.neon.tech/judoquiz?sslmode=disable',
  MIGRATION_DATABASE_URL: 'postgresql://judoquiz_migrator:example@ep-example.us-east-1.aws.neon.tech/judoquiz',
};

it('usa conexões distintas para aplicação e migrações e exige TLS verificável', () => {
  expect(productionBranch(env)).toBe(env.NEON_PRODUCTION_BRANCH_ID);
  expect(productionUrl(false, env)).toBe('postgresql://judoquiz_app:example@ep-example.us-east-1.aws.neon.tech/judoquiz?sslmode=verify-full');
  expect(productionUrl(true, env)).toBe('postgresql://judoquiz_migrator:example@ep-example.us-east-1.aws.neon.tech/judoquiz?sslmode=verify-full');
  expect(() => productionUrl(true, {...env, MIGRATION_DATABASE_URL: env.DATABASE_URL})).toThrow();
});

it('exige uma branch explícita de produção distinta do ambiente de desenvolvimento', () => {
  for (const id of ['', branch, 'main', 'example']) {
    expect(() => productionUrl(false, {...env, NEON_PRODUCTION_BRANCH_ID: id})).toThrow();
  }
});

it('rejeita role, protocolo, banco e host não autorizados', () => {
  const source = env.DATABASE_URL;
  for (const url of [source.replace('judoquiz_app', 'judoquiz_migrator'), source.replace('postgresql:', 'http:'),
                     source.replace('/judoquiz?', '/postgres?'), source.replace('.neon.tech', '.neon.tech.attacker.invalid'),
                     source.replace('.neon.tech/', '.neon.tech:9999/'), source.replace(':example@', '@')]) {
    expect(() => productionUrl(false, {...env, DATABASE_URL: url})).toThrow();
  }
});

it('exige o cabeçalho de cliente validado pela entrada pública do Render',()=>{
  expect(renderClientIpHeader('cf-connecting-ip')).toBe('cf-connecting-ip');
  for(const value of [undefined,'X-Forwarded-For','true','1'])expect(()=>renderClientIpHeader(value)).toThrow();
});

it('confere a identidade real da conexão e recusa privilégios elevados', async () => {
  const original = [...process.argv];
  process.argv.push('--neon-production');
  vi.stubEnv('NEON_PRODUCTION_BRANCH_ID', env.NEON_PRODUCTION_BRANCH_ID);
  vi.resetModules();
  try {
    const {verifyTarget} = await import('./target');
    const app = {branch: env.NEON_PRODUCTION_BRANCH_ID, db: 'judoquiz', usr: 'judoquiz_app', ns: 'public', ddl: false};
    const connection = (identity: typeof app, privileged = false,excessive=false) => ({
      query: vi.fn().mockResolvedValueOnce({rows: [identity]}).mockResolvedValueOnce({rows: [{privileged}]})
        .mockResolvedValueOnce({rows:[{excessive,can_admin:true,can_reserve_delivery:true,public_execute:false}]}),
    }) as unknown as Pool;
    await expect(verifyTarget(connection(app))).resolves.toBeUndefined();
    await expect(verifyTarget(connection({...app, usr: 'judoquiz_migrator', ddl: true}), true)).resolves.toBeUndefined();
    await expect(verifyTarget(connection({...app, branch}))).rejects.toThrow();
    await expect(verifyTarget(connection({...app, ddl: true}))).rejects.toThrow();
    await expect(verifyTarget(connection(app, true))).rejects.toThrow();
    await expect(verifyTarget(connection(app,false,true))).rejects.toThrow();
  } finally {
    process.argv = original;
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});
