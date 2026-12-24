import assert from 'node:assert/strict';
import {build} from 'vite';
import {questions} from '../src/content.ts';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {bankModule,manifest,verifyArtifact} from '../scripts/release-policy.ts';

const distribution=manifest();
const attribution='Vídeos do Instituto Kodokan';

for(const [mode,base] of [['production','/'],['github-pages','/Judoquiz/'],['github-pages','/']]){
  process.env.JUDOQUIZ_RELEASE_MODE='connected';
  process.env.JUDOQUIZ_PAGES_BASE=base;
  process.env.VITE_API_URL='https://api.example.invalid';
  const outDir=mkdtempSync(join(tmpdir(),'judoquiz-connected-'));
  try {
    const output=await build({mode,logLevel:'error',build:{outDir,emptyOutDir:false}});
    const files=[output].flat().flatMap(item=>item.output);
    const chunks=files.filter(asset=>asset.type==='chunk');
    const code=chunks.map(chunk=>chunk.code).join('\n');
    assert.ok(code.includes(process.env.VITE_API_URL)&&code.includes('JudoQuiz'));
    const modules=chunks.flatMap(chunk=>Object.keys(chunk.modules));
    assert.ok(!modules.some(bankModule));
    verifyArtifact(process.cwd(),outDir,true,questions.map(q=>q.explanation),distribution.readyForDistribution);
    assert.ok(!code.includes('youtube.com/iframe_api'),'Script experimental no release');
    assert.ok(code.includes(attribution),'Aviso de atribuição ausente do release');
    assert.ok(readFileSync(join(outDir,'index.html'),'utf8').includes('src="'+base+'assets/'),'Caminho dos scripts incorreto');
    if(mode==='github-pages'){
      const css=files.filter(asset=>asset.type==='asset'&&asset.fileName.endsWith('.css'))
        .map(asset=>typeof asset.source==='string'?asset.source:Buffer.from(asset.source).toString('utf8')).join('\n');
      for(const path of ['fonts/inter.ttf','dojo/b8acc758398481fc.svg']){
        if(distribution.approved.some(item=>item.path===path))assert.ok(css.includes(base+path),'Asset aprovado sem base do Pages: '+path);
      }
    }
    console.log(mode+' '+base+' conectado · '+questions.length+' explicações ausentes, artefato verificado');
  }finally{
    rmSync(outDir,{recursive:true,force:true});
  }
}

process.env.JUDOQUIZ_RELEASE_MODE='independent';
process.env.JUDOQUIZ_PAGES_BASE='/Judoquiz/';
process.env.VITE_API_URL='';
const independentDir=mkdtempSync(join(tmpdir(),'judoquiz-independent-'));
try{
  const output=await build({mode:'github-pages',logLevel:'error',build:{outDir:independentDir,emptyOutDir:false}});
  const chunks=[output].flat().flatMap(item=>item.output).filter(asset=>asset.type==='chunk');
  assert.ok(chunks.some(chunk=>Object.keys(chunk.modules).some(bankModule)),'Modo independente precisa do banco local');
  verifyArtifact(process.cwd(),independentDir,false,[],distribution.readyForDistribution);
  assert.ok(chunks.some(chunk=>chunk.code.includes(attribution)),'Aviso de atribuição ausente do release independente');
  console.log('github-pages independente · banco local preservado e artefato verificado');
}finally{rmSync(independentDir,{recursive:true,force:true});}
