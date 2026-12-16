import {createApp} from './app';
import {recoveryDelivery} from './delivery';
import {connect} from './db';

import {remote,developmentUrl,verifyTarget} from './target';
import {expire} from './attempts';
const DATABASE_URL=remote?developmentUrl():process.env.DATABASE_URL;
const { FRONTEND_ORIGIN = 'http://localhost:5173', API_HOST = '127.0.0.1', API_PORT = '3001'} = process.env;
if (!DATABASE_URL) throw new Error('Defina DATABASE_URL no ambiente da API.');
const port = Number(API_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('API_PORT inválida.');
const pool = connect(DATABASE_URL);
try {
  if(remote||process.env.LOCAL_ONLY)await verifyTarget(pool);
  else {
    const {rows:[target]}=await pool.query("select current_setting('neon.branch_id',true) branch");
    if(target.branch)throw Error('Para Neon use api:neon.');
  }
  if(new URL(FRONTEND_ORIGIN).origin!==FRONTEND_ORIGIN||!/^https?:/.test(FRONTEND_ORIGIN))throw Error();
  // Sleep until the earliest possible expiry so an idle branch can suspend.
  let timer:NodeJS.Timeout|undefined, running=false, changed=false;
  async function schedule(){
    if(running){changed=true;return}
    clearTimeout(timer);
    running=true;
    let delay:number|null=null;
    try{
      await expire(pool);
      const {rows:[next]}=await pool.query(`select extract(epoch from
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
  const app=createApp(pool,FRONTEND_ORIGIN,recoveryDelivery({
    JUDOQUIZ_RESEND_KEY:process.env.JUDOQUIZ_RESEND_KEY,
    JUDOQUIZ_EMAIL_FROM:process.env.JUDOQUIZ_EMAIL_FROM
  }));
  const server = app.listen(port, API_HOST, () => {
    void schedule();
    console.log(`API disponível em ${API_HOST}:${port}.`);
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
    await pool.end();
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close(() => void pool.end()));
} catch {
  console.error('Não foi possível iniciar a API. Verifique a conexão com o PostgreSQL.');
  process.exitCode = 1;
  await pool.end();
}
