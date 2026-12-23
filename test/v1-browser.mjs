import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import {readFileSync,mkdirSync} from 'node:fs';
import {once} from 'node:events';
import {createServer} from 'vite';
import {connect} from '../server/db.ts';
import {createApp} from '../server/app.ts';
import {verifyTarget} from '../server/target.ts';
import {localSettings,applicationUrl,connectionUrl} from '../server/local-env.ts';
import assert from 'node:assert/strict';
import {grades} from '../src/content.ts';

const frames=JSON.parse(readFileSync(new URL('./figma-v1.json',import.meta.url),'utf8'));
assert.equal(Object.keys(frames).length,202);
assert.equal(new Set(Object.values(frames).flat().map(row=>row[0])).size,404);
for(const [key,[desktop,mobile]] of Object.entries(frames)){
  assert.ok(desktop[1]>mobile[1]&&desktop[2]>0&&mobile[2]>0,key);
  for(const variant of [desktop,mobile])assert.ok(variant[3].length&&variant[4]>0,key);
}

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const cfg=localSettings();
const pool=connect(applicationUrl(cfg));
const owner=connect(connectionUrl(cfg,'judoquiz_migrator',readFileSync('.env.migrations','utf8').trim()));
await verifyTarget(pool);
await verifyTarget(owner,true);
const origin='http://127.0.0.1:5179';
const server=createApp(pool,origin).listen(0,'127.0.0.1');
await once(server,'listening');
process.env.VITE_API_URL='http://127.0.0.1:'+server.address().port;
const vite=await createServer({server:{host:'127.0.0.1',port:5179,strictPort:true}});
await vite.listen();
const executablePath=process.env.PLAYWRIGHT_CHROME_EXECUTABLE;
const browser=await chromium.launch({...(executablePath?{executablePath}:{channel:'chrome'}),headless:true});
const suffix=randomBytes(5).toString('hex'),password=randomBytes(20).toString('hex');
const names=['gestor','sensei','aluno','sucessor'].map(v=>v+'_'+suffix);
const dir='output/playwright/v1/';
mkdirSync(dir,{recursive:true});
let step='início',p;
const identities=new WeakMap();
async function newPage(options){
  const page=await browser.newPage(options);
  const apiOrigin='http://127.0.0.1:'+server.address().port;
  await page.route('**/*',route=>[origin,apiOrigin].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
  return page;
}
const click=async name=>{
  await p.getByRole('button',{name,exact:true}).click();
  if(['Aprovar','Publicar','Pausar rodada','Assumir turma'].includes(name)||(name==='Entregar'&&step==='atividade')){
    await p.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}).click();
  }
};
const link=name=>p.getByRole('link',{name,exact:true}).first().click();
const summary=name=>p.locator('summary').filter({hasText:name}).first().click();
const fill=(name,v)=>p.locator('input[name="'+name+'"]:visible').first().fill(v);
const see=s=>p.getByText(s,{exact:false}).first().waitFor();
const visit=async path=>{
  const classResponse=identities.has(p)&&/^\/(turmas|professor)(?:[/?]|$)/.test(path)?
    p.waitForResponse(response=>new URL(response.url()).pathname==='/api/classes'&&response.request().method()==='GET'&&response.ok()):undefined;
  if(p.url().startsWith(origin+'/'))await p.evaluate(path=>{
    history.pushState({usr:null,key:Math.random().toString(36),idx:(history.state?.idx??0)+1},'',path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  },path);
  else await p.goto(origin+path);
  if(classResponse)await classResponse;
  await p.locator('h1').first().waitFor();
};
// Bearer sessions are memory-only. A full browser reload requires another sign-in.
async function reloadAuthenticated(){
  const url=new URL(p.url()),target=url.pathname+url.search+url.hash;
  await p.reload();
  const identity=identities.get(p);
  assert.ok(identity,'Conta de teste para recarga');
  await visit('/conta');await fill('username',identity);await fill('password',password);await click('Entrar');
  await see('Minha conta');await visit(target);
}
async function capture(key,w,h){
  await p.setViewportSize({width:w,height:h});
  await p.evaluate(()=>document.fonts.ready);
  assert.ok(await p.evaluate(()=>{
    const main=document.querySelector('main'), nav=document.querySelector('.study-nav');
    if(nav&&getComputedStyle(nav).position==='fixed'){
      if(main.getBoundingClientRect().bottom>nav.getBoundingClientRect().top+1)return false;
      if(main.scrollWidth>main.clientWidth+1)return false;
    }
    return true;
  }),key+' área útil '+w);
  await p.screenshot({path:dir+key+'-'+w+'.png',fullPage:true});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,key+' '+w);
}
async function pair(key,desktop,mobile){
  await capture(key,1440,desktop);
  await capture(key,390,mobile);
}
async function frame(key){
  for(const [,w,h] of frames[key])await capture(key,w,Math.ceil(h));
}
async function account(i){
  step='cadastro '+i;
  p=await newPage({viewport:{width:1440,height:900}});
  p.setDefaultTimeout(6000);
  p.on('dialog',dialog=>dialog.accept());
  await visit('/conta');
  if(!i)for(const w of [390,360,834,1440])await capture('login',w,w===390?844:900);
  await click('Criar conta');
  await fill('username',names[i]);await fill('email',names[i]+'@example.test');await fill('password',password);
  await click('Criar conta');
  await see('Conta criada');
  if(!i)await owner.query("update judoquiz_accounts set role='admin' where username=$1 and email=$2",[names[i],names[i]+'@example.test']);
  await fill('username',names[i]);await fill('password',password);await click('Entrar');
  await see('Minha conta');
  identities.set(p,names[i]);
  if(i===1||i===3){
    await summary('Papéis e acessos');
    for(const [k,v] of Object.entries({name:'Teste Sintético',academy:'Dojô',grade:'Roxa',reason:'Ensino'}))await fill(k,v);
    await click('Solicitar acesso docente');await see('Solicitação enviada');
  }
  return p;
}
try{
  step='visitante';
  p=await newPage();
  p.setDefaultTimeout(9000);
  await visit('/');await see('Prepare-se para a próxima faixa');await pair('inicio',900,1003);
  await link('Como funciona');await pair('funcionamento',900,844);
  await visit('/recuperar');await pair('recuperar',900,844);
  await click('Já tenho o código');await frame('LOG04');
  await visit('/conta?criar=1');await frame('AUT01');
  await visit('/inexistente');await frame('SUP07');
  await visit('/treino');
  await click('Saudações');
  await p.locator('.availability button:enabled').waitFor();
  await p.locator('.availability button').click();
  await p.locator('.option').first().waitFor();
  await frame('QZ03');
  assert.ok(await p.locator('.question img').first().evaluate(img=>img.complete&&img.naturalWidth>0||img.decode().then(()=>true)));
  await p.locator('.option').first().click();
  await click('Próxima questão');
  await p.locator('.option').first().click();await click('Ver resultado');
  await see('Resultado do treino');await frame('RES06');
  await p.close();
  const admin=await account(0),teacher=await account(1),student=await account(2),successor=await account(3);
  step='perfil';
  p=student;
  await see('Papéis e acessos');await pair('conta',900,968);
  await link('Segurança');await see('Confirmar nova senha');await pair('seguranca',900,865);
  await visit('/historico');await see('Nenhuma tentativa');await frame('SUP02');
  await visit('/gestao');await see('Acesso negado');await frame('SUP06');
  await visit('/faixas');await see('Escolha a faixa');await frame('EST01');
  await visit('/requisitos');await see('Requisitos por faixa');await frame('BIB00');
  for(const [i,g] of grades.entries()){
    await visit('/requisitos?faixa='+g.id);
    await p.getByRole('heading',{name:g.name,exact:true}).waitFor();
    await frame('BIB'+String(i+3).padStart(2,'0'));
  }
  await visit('/requisitos?faixa=amarela&anteriores=1');await frame('BIB02');
  await visit('/');await see('Bem-vindo ao dojô');await frame('ALU00');
  await visit('/treino');await p.locator('.availability button:enabled').waitFor();await frame('EST03');
  await visit('/simulado/cinza');await p.locator('.availability button:enabled').waitFor();await frame('EST05');
  await visit('/conta?editar=1');
  await fill('physical','Azul');
  const oversizedPhoto='public/dojo/968e3b44fb8b89e4.png';
  await p.locator('input[type=file]').setInputFiles(oversizedPhoto);
  const profilePreview=p.getByAltText('Prévia da foto');
  await profilePreview.waitFor();
  const profilePhoto=await profilePreview.getAttribute('src');
  assert.ok(profilePhoto.startsWith('data:image/')&&profilePhoto.length<=16000);
  await click('Salvar perfil de estudo');await see('Dados atualizados.');
  const avatar=p.locator('.account-link .avatar img');
  await avatar.waitFor();
  assert.equal(await avatar.getAttribute('src'),profilePhoto);
  await reloadAuthenticated();await see('Salvar perfil de estudo');
  assert.equal(await p.locator('input[name=physical]').inputValue(),'Azul');
  assert.equal(await profilePreview.getAttribute('src'),profilePhoto);
  assert.equal(await avatar.getAttribute('src'),profilePhoto);
  await click('Remover imagem');await click('Salvar perfil de estudo');await see('Dados atualizados.');
  await avatar.waitFor({state:'detached'});
  await reloadAuthenticated();await see('Salvar perfil de estudo');
  assert.equal(await profilePreview.count(),0);
  await frame('ALU03');
  await visit('/conta');await summary('Papéis e acessos');await frame('ALU06');
  step='aprovação';
  p=admin;await link('Administração');
  await see('Validar professores');
  await pair('gestao',942,1084);
  await link('Programa de graduação');
  await see('Progressão virtual');await pair('programa',900,889);
  await link('Progressão virtual');await see('Limites e proteção');await pair('pontuacao',1231,1474);
  await visit('/gestao/banco');await see('Nova questão');await pair('banco',974,1130);
  await link('Arquivos e fontes');
  await p.getByRole('combobox',{name:'Tipo',exact:true}).selectOption('image');
  await p.getByRole('combobox',{name:'Arquivo',exact:true}).selectOption({index:1});
  await see('Questões publicadas');await frame('ADM12');
  await visit('/gestao/banco');
  await click('Nova questão');await frame('ADM11');
  await p.getByRole('combobox',{name:'Mídia',exact:true}).selectOption({index:1});
  await see('Conferência editorial');
  assert.equal(await p.getByRole('button',{name:'Publicar versão'}).isDisabled(),true);
  await p.getByLabel('Autorização de uso verificada').check();
  assert.equal(await p.getByRole('button',{name:'Publicar versão'}).isDisabled(),true);
  await fill('author','Autor sintético');
  await fill('license','Uso local de teste');
  assert.equal(await p.getByRole('button',{name:'Publicar versão'}).isEnabled(),true);
  await p.locator('.editor-media').scrollIntoViewIfNeeded();
  await pair('midia',915,1068);
  await visit('/gestao');
  await link('Gerenciar usuários');
  await p.getByLabel('Buscar usuário').fill(names[2]);await summary(names[2]);
  await frame('ADM03');await summary('Papéis e permissões');await frame('ADM08');
  await visit('/gestao');await link('Validar professores');
  for(const i of [1,3]){
    await p.getByLabel('Buscar usuário').fill(names[i]);await summary(names[i]);
    if(i===1)await frame('ADM06');
    await p.locator('details').filter({hasText:names[i]}).getByRole('button',{name:'Aprovar',exact:true}).first().click();
    await click('Confirmar');
    await p.locator('summary').filter({hasText:names[i]+' · Solicitação pendente'}).waitFor({state:'detached'});
  }
  step='filtros administrativos';
  await visit('/gestao/registro');
  await p.getByRole('combobox',{name:/Operação/}).selectOption('approved');
  const search=p.getByLabel('Buscar por usuário');
  await search.fill(' '+names[1].toUpperCase()+' ');
  const events=p.locator('article.delivery');
  assert.equal(await events.count(),1);
  assert.ok((await events.innerText()).includes(names[1]));
  await search.fill('sem-usuario-'+names[1]);
  await see('Nenhum registro encontrado.');
  step='turma';
  p=teacher;await visit('/turmas');await summary('Nova turma');await fill('name','Turma azul');await frame('PRO03');
  await p.locator('input[type=file]').setInputFiles(oversizedPhoto);
  const classPreview=p.getByAltText('Prévia da foto');
  await classPreview.waitFor();
  const classPhoto=await classPreview.getAttribute('src');
  assert.ok(classPhoto.startsWith('data:image/')&&classPhoto.length<=16000);
  await click('Criar turma');
  const classSummary=p.locator('summary').filter({hasText:'Turma azul'});
  const classThumbnail=classSummary.locator('img.class-photo');
  await classThumbnail.waitFor();
  assert.equal(await classThumbnail.getAttribute('src'),classPhoto);
  assert.equal(await classSummary.evaluate(e=>e.parentElement.open),false);
  await reloadAuthenticated();await classThumbnail.waitFor();
  assert.equal(await classThumbnail.getAttribute('src'),classPhoto);
  await visit('/professor');
  const teacherThumbnail=p.getByRole('link',{name:'Turma azul',exact:true}).locator('img.class-photo');
  await teacherThumbnail.waitFor();
  assert.equal(await teacherThumbnail.getAttribute('src'),classPhoto);
  await visit('/turmas');await summary('Turma azul');
  await summary('Editar turma');
  assert.equal(await p.locator('input[name=image]').last().inputValue(),classPhoto);
  await p.getByRole('button',{name:'Remover imagem',exact:true}).last().click();
  await click('Salvar turma');await see('Dados atualizados.');
  await classThumbnail.waitFor({state:'detached'});
  await reloadAuthenticated();await summary('Turma azul');
  await summary('Código e link');const code=await p.locator('a[href*="codigo="]').getAttribute('href');
  step='permissões';
  await summary('Convidar auxiliar');await fill('user',names[3]);await click('Enviar convite');
  await see(names[3]+' · Convite enviado');
  p=successor;await visit('/turmas');await summary('Turma azul');await frame('TUR06');await click('Aceitar convite');await see('Turma azul · Auxiliar');await frame('PRO21');
  p=teacher;await visit('/turmas');await summary('Turma azul');await summary(names[3]);await frame('PRO10');await link('Permissões de '+names[3]);
  await see('Salvar permissões');
  assert.equal(await p.locator('input[type=checkbox]:checked').count(),6);
  for(const w of [1440,834,360,390])await capture('permissoes',w,w===390?1280:1124);
  await p.getByLabel('Ver respostas individuais').check();
  await click('Salvar permissões');await click('Confirmar');
  await p.waitForURL('**/turmas?turma=*');await see('Minhas turmas');
  await reloadAuthenticated();await summary(names[3]);await link('Permissões de '+names[3]);
  await see('Salvar permissões');assert.ok(await p.getByLabel('Ver respostas individuais').isChecked());
  step='matrícula';
  p=student;await visit('/turmas');await summary('Entrar com código');await frame('TUR02');
  await visit(code);await click('Solicitar entrada');await see('Pedido enviado');await visit('/turmas');await see('Pedido enviado');await frame('TUR03');
  p=teacher;await visit('/turmas');await summary('Turma azul');await summary(names[2]);await frame('PRO07');await click('Aprovar matrícula');await see(names[2]+' · Aluno');
  step='atividade';
  await summary('Novo simulado');await fill('name','Avaliação azul');await frame('SIM02');
  await p.getByLabel('Quantidade').fill('1');await see('Selecionar questões');
  await p.getByRole('combobox',{name:'Categoria',exact:true}).selectOption('rei');
  await p.waitForResponse(r=>r.url().endsWith('/bank'),{timeout:500}).catch(()=>{});
  await click('Gerar seleção');await see('Selecionar questões · 1');await frame('SIM04');await click('Salvar rascunho');await summary('Avaliação azul');
  await summary('Prévia e destinatários');await frame('SIM07');await link('Prévia do aluno');
  await p.getByRole('radio').first().check();await pair('previa',900,927);
  await link('Voltar à turma');await summary('Avaliação azul');await click('Publicar');await see('Publicada');
  await pair('turma',900,972);
  await capture('turma',360,800);
  p=student;await visit('/turmas');await see('Turma azul');for(const w of [1440,834,360,390])await capture('matricula',w,w===390?1012:956);await summary('Turma azul');await summary('Avaliação azul');await frame('ATV01');await click('Iniciar atividade');
  await pair('atividade',900,869);
  await click('Sair');
  await see('Sair da atividade?');
  await click('Cancelar');
  await p.locator('.option').first().click();await click('Entregar');await see('Atividade entregue');
  await reloadAuthenticated();await see('Atividade entregue');
  await frame('ATV04');
  step='notas';
  p=teacher;await visit('/turmas');await summary('Turma azul');await summary('Avaliação azul');await see('Nota considerada');
  await visit('/professor');await see('Criar turma');await pair('professor',900,870);
  await visit('/professor/simulados');await see('Avaliação azul');await pair('simulados',900,844);
  await visit('/professor/entregas');await link('Avaliação azul');await see('Média das entregas');
  await capture('entregas',1440,949);await capture('entregas',390,1129);
  await link(names[2]);await see('Nota considerada');await pair('aluno',900,844);
  await link('Tentativa 1');await see('Resposta do aluno');await pair('tentativa',900,942);
  await reloadAuthenticated();await see('Resposta do aluno');
  await link('Voltar às entregas');await link('Entregas pendentes');await see('Nenhum participante');
  await frame('REL05');
  step='oficial';
  p=student;await visit('/conta');await link('Simulado da minha faixa');
  await p.locator('.availability button:enabled').waitFor();await frame('EST04');
  await p.locator('.availability button').click();await p.locator('.option').first().click();await click('Pausar rodada');
  await see('Retomar simulado');await pair('retomada',900,931);await reloadAuthenticated();await p.getByRole('button',{name:/Retomar simulado/}).click();
  await see('Questão 2 de 7');await reloadAuthenticated();await see('Questão 2 de 7');
  for(let i=2;i<=7;i++){await p.locator('.option').first().click();await click(i===7?'Entregar':'Próxima questão')}
  await see('Resultado do simulado');
  await frame('RES01');
  await p.getByRole('link',{name:/^Revisar/}).first().click();
  await see('Revise suas respostas');
  await p.getByRole('link',{name:/Todas \(/}).first().click();
  await frame('REV01');
  await p.getByRole('button',{name:'Favoritar'}).first().click();
  await see('Dados atualizados.');
  await summary('Reportar erro');await frame('EST08');
  await p.locator('textarea:visible').first().fill('Verificação sintética da referência.');
  await click('Enviar');
  await see('Relato enviado.');await frame('EST09');
  await visit('/conta');await summary('Questões favoritas');await frame('EST10');
  await visit('/minha-faixa');await see('Último simulado');await frame('ALU07');
  await visit('/conta');await link('Faixas e pontos');await see('Limites por faixa');
  for(const w of [1440,834,360,390])await capture('faixas',w,w===390?1353:1131);
  step='transferência';
  p=teacher;await visit('/turmas');await summary('Turma azul');await summary('Transferir turma');await fill('user',names[3]);await click('Enviar convite');await click('Confirmar');await see('Transferência pendente');await frame('PRO15');
  p=successor;await visit('/turmas');await summary('Turma azul');await frame('PRO17');await click('Assumir turma');await see('Turma azul · Responsável');await frame('PRO18');
  step='exclusão';
  await visit('/conta');await click('Excluir conta');await see('Turma azul');
  await p.locator('input[name=currentPassword]').last().fill(password);await click('Confirmar exclusão');
  await p.getByRole('dialog').waitFor();
  await p.setViewportSize({width:1440,height:900});
  await p.getByRole('dialog').screenshot({path:dir+'exclusao-490.png'});
  await p.setViewportSize({width:390,height:844});
  await p.getByRole('dialog').screenshot({path:dir+'exclusao-350.png'});
  await p.keyboard.press('Escape');
  await p.getByRole('dialog').waitFor({state:'detached'});
  await p.locator('button:enabled').filter({hasText:'Confirmar exclusão'}).waitFor();
  await p.locator('input[name=currentPassword]').last().fill(password);
  await click('Confirmar exclusão');
  await click('Excluir definitivamente');
  await see('Conta excluída');await frame('ALU09');
  p=student;await visit('/historico');await see('Avaliação azul');
  await pair('tentativas',956,1008);
  await link('Filtrar histórico');
  await p.getByLabel('Modalidade').selectOption({label:'Atividade de turma'});
  await p.getByRole('button',{name:'Ver tentativas (1)'}).scrollIntoViewIfNeeded();
  await capture('historico',360,800);
  await capture('historico',390,1039);
  await capture('historico',1440,931);
  await click('Ver tentativas (1)');
  await reloadAuthenticated();
  await see('Avaliação azul');
  assert.equal(await p.locator('.account-history li').count(),1);
  console.log('Fluxos V1 verificados no Chrome');
}catch(e){
  console.error('Falha em '+step,e.name, e.stack?.split('\n').filter(l=>l.includes('v1-browser.mjs')).at(-1));
  console.log(new URL(p.url()).pathname.split('/')[1],await p.locator('[role=alert]').allTextContents());
  process.exitCode=1;
}finally{
  await browser.close();await vite.close();server.close();
  await pool.query("delete from judoquiz_accounts where username=any($1) and email=username||'@example.test'",[names]);
  await pool.end();await owner.end();
}
