import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {build,preview} from 'vite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
// Override even an inherited VITE_API_URL. Keep this test out of the deployable dist.
process.env.VITE_API_URL='';
const mode='github-pages';
const outDir=await mkdtemp(resolve('node_modules/.judoquiz-offline-'));
let browser,server;
try{
  await build({mode,logLevel:'error',build:{outDir,emptyOutDir:false}});
  server=await preview({mode,build:{outDir},preview:{port:5196,strictPort:true,host:'127.0.0.1'}});
  browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(8000);
  const origin='http://127.0.0.1:5196';
  let apiCalls=0;
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.startsWith('/api/'))apiCalls++;
    return url.origin===origin?route.continue():route.abort();
  });
  await page.goto(origin+'/Judoquiz/#/treino');
  await page.getByRole('button',{name:'Saudações',exact:true}).click();
  await page.locator('.availability button:enabled').click();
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
  console.log('Pages sem API · hash, correção, revisão e persistência após recarga verificados');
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
