import {createApp} from './app';
import {budgetedDelivery,recoveryDelivery} from './delivery';
import {connect} from './db';

import {remote,production,developmentUrl,productionUrl,verifyTarget,renderClientIpHeader} from './target';
import {expire} from './attempts';
import type {Pool} from 'pg';

let pool: Pool|undefined;
try {
  const databaseUrl=production?productionUrl():remote?developmentUrl():process.env.DATABASE_URL;
  if (!databaseUrl) throw Error('Defina DATABASE_URL no ambiente da API.');
  const origin = process.env.FRONTEND_ORIGIN ?? (production ? '' : 'http://localhost:5173');
  const host = process.env.API_HOST ?? (production ? '0.0.0.0' : '127.0.0.1');
  const port = Number((production ? process.env.PORT : undefined) ?? process.env.API_PORT ?? (production ? '10000' : '3001'));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Porta inválida.');
  if(new URL(origin).origin!==origin||!(production?/^https:/:/^https?:/).test(origin))throw Error('Origem inválida.');
  const db=connect(databaseUrl);
  pool=db;
  if(remote||production||process.env.LOCAL_ONLY)await verifyTarget(db);
  else {
    const {rows:[target]}=await db.query("select current_setting('neon.branch_id',true) branch");
    if(target.branch)throw Error('Para Neon use o modo explícito de desenvolvimento ou produção.');
  }
  if (production) {
    const {rows:[schema]} = await db.query(`select to_regclass('public.jq_email_verify') is not null
      and to_regprocedure('public.jq_reserve_email_delivery()') is not null as ready`);
    if (!schema.ready) throw Error('Aplique as migrações antes de iniciar a API de produção.');
  }
  // Sleep until the earliest possible expiry so an idle branch can suspend.
  let timer:NodeJS.Timeout|undefined, running=false, changed=false;
  async function schedule(){
    if(running){changed=true;return}
    clearTimeout(timer);
    running=true;
    let delay:number|null=null;
    try{
      await expire(db);
      const {rows:[next]}=await db.query(`select extract(epoch from
        (min(coalesce(deadline,seen+interval '24 hours 90 seconds'))-clock_timestamp()))*1000 as ms
        from judoquiz_attempts where completed_at is null and (deadline is not null or config @> '{"official":true}')`);
      if(next.ms!==null)delay=Math.min(2147483647,Math.max(50,Number(next.ms)));
    }catch{
      console.error('Falha ao verificar vencimentos.');
      delay=30000;
    }finally{
      running=false;
      if(changed){delay=50;changed=false}
      if(delay!==null)timer=setTimeout(schedule,delay).unref();
    }
  }
  const app=createApp(db,origin,budgetedDelivery(db,recoveryDelivery({
    JUDOQUIZ_RESEND_KEY:process.env.JUDOQUIZ_RESEND_KEY,
    JUDOQUIZ_EMAIL_FROM:process.env.JUDOQUIZ_EMAIL_FROM
  })),production);
  if (production) app.set('clientIpHeader',renderClientIpHeader(process.env.API_CLIENT_IP_HEADER));
  const server = app.listen(port, host, () => {
    void schedule();
    console.log(`API disponível em ${host}:${port}.`);
  });
  server.on('request',(req,res)=>{
    if(req.method==='PATCH'&&req.url?.startsWith('/api/attempts/')){
      res.once('finish',()=>{if(res.statusCode<300&&'body' in req&&(req.body as {pause?:boolean})?.pause)void schedule()});
    }
    if(req.method==='POST'&&/^\/api\/(attempts|classes\/[^/]+\/start)\/?(\?|$)/i.test(req.url??''))
      res.once('finish',()=>{if(res.statusCode<300)void schedule()});
  });
  server.on('error', async () => {
    console.error('Não foi possível abrir a porta da API.');
    process.exitCode = 1;
    await db.end();
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close(() => void db.end()));
} catch {
  console.error(production
    ? 'Não foi possível iniciar a API de produção. Verifique a branch Neon, o papel da aplicação, as migrações e a origem HTTPS.'
    : 'Não foi possível iniciar a API. Verifique a conexão com o PostgreSQL.');
  process.exitCode = 1;
  await pool?.end();
}
