import {resolve} from 'node:path';
import {questions} from '../src/content';
import {verifyArtifact} from './release-policy';

const mode=process.env.JUDOQUIZ_RELEASE_MODE;
if(mode!=='connected'&&mode!=='independent')throw Error('Modo de distribuição não selecionado.');
verifyArtifact(process.cwd(),resolve('dist'),mode==='connected',questions.map(q=>q.explanation),process.argv.includes('--require-ready'));
console.log('Artefato conferido pelo manifesto e pelo modo de distribuição.');
