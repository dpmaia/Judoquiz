// @vitest-environment node
import {expect,it} from 'vitest';
import {releaseMode,pagesBase,manifest,verifyArtifact} from '../scripts/release-policy';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

it('exige modo explícito e uma origem HTTPS exata para o release conectado',()=>{
  expect(()=>releaseMode('github-pages','build',undefined,'')).toThrow();
  for(const api of ['', 'http://example.invalid','https://example.invalid/api','https://user@example.invalid','https://example.invalid/?a=b']){
    expect(()=>releaseMode('github-pages','build','connected',api)).toThrow();
  }
  expect(releaseMode('github-pages','build','connected','https://example.invalid')).toBe('connected');
  expect(releaseMode('github-pages','build','independent','')).toBe('independent');
  expect(()=>releaseMode('github-pages','build','independent','https://example.invalid')).toThrow();
  expect(releaseMode('production','serve',undefined,'http://localhost:3001')).toBeUndefined();
  expect(()=>releaseMode('production','build',undefined,'https://example.invalid')).toThrow();
  expect(releaseMode('production','build',undefined,'http://localhost:3001')).toBeUndefined();
});

it('aceita somente os caminhos previstos para Pages e o domínio próprio',()=>{
  expect(pagesBase('github-pages',undefined)).toBe('/Judoquiz/');
  expect(pagesBase('github-pages','/Judoquiz/')).toBe('/Judoquiz/');
  expect(pagesBase('github-pages','/')).toBe('/');
  expect(pagesBase('production','/Judoquiz/')).toBe('/');
  expect(()=>pagesBase('github-pages','https://judoquiz.com.br')).toThrow();
  expect(()=>pagesBase('github-pages','/other/')).toThrow();
});

it('rejeita artefatos não autorizados e bloqueia a publicação sem decisão',()=>{
  const root=mkdtempSync(join(tmpdir(),'judoquiz-manifest-'));
  try{
    const dist=join(root,'dist');mkdirSync(dist);mkdirSync(join(dist,'assets'));
    writeFileSync(join(root,'release-assets.json'),JSON.stringify({readyForDistribution:false,decision:'',approved:[],excluded:[],pending:['videos/example.mp4']}));
    expect(manifest(root).approved).toEqual([]);
    writeFileSync(join(dist,'index.html'),'<html></html>');
    writeFileSync(join(dist,'assets','app.js'),'const app=1');
    expect(()=>verifyArtifact(root,dist,true,['resposta reservada'])).not.toThrow();
    expect(()=>verifyArtifact(root,dist,true,[],true)).toThrow(/não aprovada/);
    writeFileSync(join(dist,'assets','app.js'),'resposta reservada');
    expect(()=>verifyArtifact(root,dist,true,['resposta reservada'])).toThrow(/Explicação/);
    writeFileSync(join(dist,'assets','app.js'),'const app=1');
    writeFileSync(join(dist,'assets','app.js.map'),'{}');
    expect(()=>verifyArtifact(root,dist,true,[])).toThrow(/inesperado/);
  }finally{rmSync(root,{recursive:true,force:true});}
});

it('exige decisão para todo o inventário e confere o conteúdo dos assets aprovados',()=>{
  const root=mkdtempSync(join(tmpdir(),'judoquiz-assets-'));
  try{
    const dist=join(root,'dist'),publicDir=join(root,'public');
    mkdirSync(join(publicDir,'dojo'),{recursive:true});mkdirSync(join(dist,'dojo'),{recursive:true});
    const asset='synthetic fixture';
    writeFileSync(join(publicDir,'dojo','approved.png'),asset);
    writeFileSync(join(publicDir,'dojo','excluded.png'),'excluded fixture');
    writeFileSync(join(dist,'dojo','approved.png'),asset);writeFileSync(join(dist,'index.html'),'<html></html>');
    writeFileSync(join(root,'release-assets.json'),JSON.stringify({readyForDistribution:true,decision:'Teste sintético',
      approved:[{path:'dojo/approved.png',sha256:createHash('sha256').update(asset).digest('hex'),authorization:'Teste'}],
      excluded:[{path:'dojo/excluded.png',reason:'Teste'}],pending:[]}));
    expect(()=>verifyArtifact(root,dist,true,[],true)).not.toThrow();
    writeFileSync(join(publicDir,'dojo','unknown.png'),'unknown');
    expect(()=>verifyArtifact(root,dist,true,[],true)).toThrow(/não inventariado/);
    expect(()=>verifyArtifact(root,dist,true,[],false)).not.toThrow();
    writeFileSync(join(dist,'dojo','approved.png'),'modified');
    expect(()=>verifyArtifact(root,dist,true,[],false)).toThrow(/diverge/);
  }finally{rmSync(root,{recursive:true,force:true});}
});
