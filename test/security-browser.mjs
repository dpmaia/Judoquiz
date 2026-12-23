import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {connect} from '../server/db.ts';
import {createApp} from '../server/app.ts';
import {applicationUrl,localSettings} from '../server/local-env.ts';
import {verifyTarget} from '../server/target.ts';
import {createServer} from 'vite';

// Run exclusively against a disposable local PostgreSQL instance.
const pool=connect(applicationUrl(localSettings()));
await verifyTarget(pool);
const origin='http://127.0.0.1:5198';
let verification='';
const server=createApp(pool,origin,async(_,code,purpose)=>{if(purpose==='verify')verification=code;}).listen(0,'127.0.0.1');
await once(server,'listening');
const apiOrigin='http://127.0.0.1:'+server.address().port;
process.env.VITE_API_URL=apiOrigin;
const vite=await createServer({server:{host:'127.0.0.1',port:5198,strictPort:true}});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const username='security_'+randomBytes(6).toString('hex'),password=randomBytes(20).toString('hex');
let browser,account;
try{
  await vite.listen();
  const registration=await fetch(apiOrigin+'/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password,email:username+'@example.test'})});
  assert.equal(registration.status,201);account=await registration.json();
  const executablePath=process.env.PLAYWRIGHT_CHROME_EXECUTABLE;
  browser=await chromium.launch({... (executablePath?{executablePath}:{channel:'chrome'}),headless:true});
  const page=await browser.newPage();
  await page.route('**/*',route=>[origin,apiOrigin].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
  async function login(){
    await page.locator('input[name=username]').fill(username);
    await page.locator('input[name=password]').fill(password);
    const response=page.waitForResponse(response=>response.url()===apiOrigin+'/api/sessions'&&response.request().method()==='POST');
    await page.getByRole('button',{name:'Entrar',exact:true}).click();
    const session=await response;assert.equal(session.status(),200);
    await page.getByRole('heading',{name:'Minha conta'}).waitFor();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('judoquiz-session')),null);
    return 'Bearer '+(await session.json()).token;
  }
  await page.goto(origin+'/conta');await login();
  await page.getByRole('link',{name:/Segurança/}).first().click();
  await page.getByRole('button',{name:'Enviar código de confirmação'}).click();
  await page.getByText('Código de confirmação solicitado.',{exact:false}).waitFor();
  assert.ok(verification);
  await page.locator('input[name=code]').fill(verification);
  await page.getByRole('button',{name:'Confirmar e-mail',exact:true}).click();
  await page.getByText('E-mail confirmado para recuperação de acesso.').waitFor();
  await page.getByRole('link',{name:/Voltar/}).first().click();
  await page.getByRole('heading',{name:'Minha conta'}).waitFor();

  await page.route(apiOrigin+'/api/sessions/current',route=>route.fulfill({status:503,contentType:'application/json',body:'{"error":"temporário"}',headers:{'Access-Control-Allow-Origin':origin}}));
  await page.getByRole('button',{name:'Sair',exact:true}).click();
  await page.getByText('a revogação no servidor não foi confirmada',{exact:false}).waitFor();
  await page.unroute(apiOrigin+'/api/sessions/current');
  const active=await login();
  await page.getByRole('button',{name:'Sair',exact:true}).click();
  await page.getByRole('heading',{name:'Entrar'}).waitFor();
  assert.equal((await fetch(apiOrigin+'/api/me',{headers:{Authorization:active}})).status,401);
  await login();
  await page.reload();
  await page.getByRole('heading',{name:'Entrar'}).waitFor();
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('judoquiz-session')),null);
  console.log('Navegador · e-mail confirmado, sessão em memória, recarga e logout validados.');
}finally{
  await browser?.close();await vite.close();server.close();
  if(account)await pool.query('delete from judoquiz_accounts where id=$1',[account.id]);
  await pool.end();
}
