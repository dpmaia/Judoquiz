import assert from 'node:assert/strict';
import {build} from 'vite';
import {questions} from '../src/content.ts';

for(const mode of ['production','github-pages']){
  process.env.VITE_API_URL='http://127.0.0.1:3001';
  const output=await build({mode,logLevel:'error',build:{write:false}});
  const chunks=[output].flat().flatMap(item=>item.output).filter(asset=>asset.type==='chunk');
  const code=chunks.map(chunk=>chunk.code).join('\n');
  assert.ok(code.includes(process.env.VITE_API_URL)&&code.includes('JudoQuiz'));
  const modules=chunks.flatMap(chunk=>Object.keys(chunk.modules));
  assert.ok(!modules.some(id=>/\/(content|expandedContent|theoryContent|playlist)\.(ts|json)$/.test(id)));
  for(const question of questions){
    assert.ok(!code.includes(question.explanation),'Explicação no pacote de navegador');
  }
  console.log(mode+' conectado · '+questions.length+' explicações ausentes, módulos do banco ausentes');
}
