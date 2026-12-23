import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {build,preview} from 'vite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
// Override even an inherited VITE_API_URL. Keep this test out of the deployable dist.
process.env.VITE_API_URL='';
delete process.env.JUDOQUIZ_RELEASE_MODE;
// This local-only exercise has the complete study assets, unlike a distribution artifact.
const mode='production';
const outDir=await mkdtemp(resolve('node_modules/.judoquiz-offline-'));
let browser,server;
try{
  await build({mode,base:'/Judoquiz/',logLevel:'error',build:{outDir,emptyOutDir:false}});
  server=await preview({mode,base:'/Judoquiz/',build:{outDir},preview:{port:5196,strictPort:true,host:'127.0.0.1'}});
  const executablePath=process.env.PLAYWRIGHT_CHROME_EXECUTABLE;
  browser=await chromium.launch({...(executablePath?{executablePath}:{channel:'chrome'}),headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(8000);
  const origin='http://127.0.0.1:5196';
  let apiCalls=0;
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.includes('/api/'))apiCalls++;
    return url.origin===origin?route.continue():route.abort();
  });
  const home=origin+'/Judoquiz/#/';
  const link=name=>page.getByRole('main').getByRole('link',{name,exact:true}).click();
  const checkGuestLinks=async()=>{
    assert.equal(await page.locator('a[href*="/conta"],a[href*="/turmas"],a[href*="/recuperar"]').count(),0);
  };
  await page.goto(home);
  await page.getByRole('heading',{name:'Prepare-se para a próxima faixa'}).waitFor();
  await page.locator('.welcome img').evaluate(img=>img.decode());
  await checkGuestLinks();
  for(const width of [1440,768,360,390]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Início em '+width+'px');
  }
  await link('Como funciona');
  await page.getByRole('heading',{name:'Estudo como visitante'}).waitFor();
  await checkGuestLinks();
  await link('Requisitos por faixa');
  await page.locator('.belt-directory a[href$="faixa=cinza"]').click();
  await link('Requisitos anteriores');
  await page.locator('.requirement-list').first().waitFor();
  await link('Voltar à Cinza');
  await link('Estudar esta faixa');
  await page.getByRole('heading',{name:'Configure o simulado'}).waitFor();
  assert.equal(new URL(page.url()).hash,'#/simulado/cinza');
  await page.goto(home);
  await link('Escolher faixa');
  await page.getByRole('heading',{name:'Escolha a faixa'}).waitFor();
  assert.equal(await page.locator('.belt-directory a').count(),11);
  await page.locator('.belt-directory a').first().click();
  await page.locator('.availability button:enabled').click();
  await page.locator('.option').first().waitFor();
  await page.getByRole('button',{name:'Sair',exact:true}).click();
  await page.getByRole('button',{name:'Confirmar'}).click();
  await page.getByRole('heading',{name:'Escolha a faixa'}).waitFor();
  await page.getByRole('link',{name:'Judô Quiz, início'}).click();
  await link('Treino livre');
  await page.getByRole('button',{name:'Saudações',exact:true}).click();
  await page.locator('.availability button:enabled').click();
  await page.locator('.option').first().waitFor();
  assert.equal(new URL(page.url()).hash,'#/quiz');
  for(let i=0;i<2;i++){
    await page.locator('.option').first().click();
    await page.locator('.feedback').waitFor();
    await page.getByRole('button',{name:i?'Ver resultado':'Próxima questão'}).click();
  }
  await page.getByRole('link',{name:/^Revisar/}).first().click();
  await page.getByRole('link',{name:/Todas \(/}).click();
  await page.reload();
  await page.locator('.review-card').first().waitFor();
  assert.equal(await page.locator('.review-card').count(),2);
  assert.equal(apiCalls,0);
  console.log('Pages sem API · V1, requisitos, simulado, treino, correção, revisão e recarga verificados');
  await page.unrouteAll({behavior:'wait'});
  await page.goto(pathToFileURL('output/playwright/v1/index.html').href);
  await page.locator('#filtro').selectOption('2');
  await page.locator('#busca').fill('ADM12');
  await page.locator('details:visible summary').click();
  await page.locator('details[open] img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
  console.log('Índice visual · filtro e par de imagens verificados');
}finally{
  try{
    await browser?.close();
  }finally{
    server?.httpServer.close();
    await rm(outDir,{recursive:true,force:true,maxRetries:3});
  }
}
