import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {questions,requirements,media} from '../src/content';
import type {Question} from '../src/domain';
import {audit,check,field} from './classes';
import {object} from './validation';

export async function editOfficial(db:PoolClient,actor:string,id:unknown,data:unknown,publish:boolean) {
  const b=object(data,['prompt','options','answer','explanation','reference','archived','requirementId','mediaSource','mediaApproved','version','author','license','start','end']);
  const key=id===null?'official-'+randomUUID():field(id);
  await db.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[key]);
  const {rows:[saved]}=await db.query('select question from jq_bank where id=$1',[key]);
  const {rows:[draft]}=await db.query('select question from jq_editorial where id=$1',[key]);
  const previous:Question|undefined=saved?.question??questions.find(q=>q.id===key);
  check(previous||draft||id===null,'Questão inexistente.');
  const version=previous?.version??(previous?1:0);
  check(b.version===version,'A versão mudou. Recarregue a questão.');
  const options=b.options;
  check(Array.isArray(options)&&options.length===4&&new Set(options.map(v=>field(v,500))).size===4&&options.includes(b.answer),'Preencha quatro alternativas diferentes e selecione a correta.');
  const requirement=requirements.find(r=>r.id===b.requirementId);
  check(requirement,'Escolha um requisito do programa.');
  const source=b.mediaSource?questions.find(q=>q.id===b.mediaSource&&(q.mediaId||q.imagePath)):undefined;
  check(!b.mediaSource||source,'Demonstração indisponível.');
  check(!source?.scope||previous?.scope,'Conteúdo complementar não pode integrar o simulado oficial.');
  check(!publish||!source||b.mediaApproved===true||b.archived===true,'Verifique a autorização da mídia ou salve um rascunho.');
  const author=source&&b.author?field(b.author,200):undefined;
  const license=source&&b.license?field(b.license,500):undefined;
  check(!publish||!source||b.archived===true||author&&license,'Registre a autoria e a licença da mídia.');
  const file=media.find(m=>m.id===source?.mediaId);
  let clip;
  if(file){
    const start=b.start??file.start,end=b.end??file.end;
    check(typeof start==='number'&&Number.isFinite(start)&&start>=file.start,'O início deve respeitar o trecho cadastrado.');
    check(end===undefined||typeof end==='number'&&Number.isFinite(end)&&end>start&&(file.end===undefined||end<=file.end),'Confira o fim do trecho autorizado.');
    clip={...file,start,end};
  }
  const revised:Question={
    id:key,version:publish?version+1:version,requirementId:requirement.id,category:requirement.category,
    introducedAt:requirement.gradeId,scope:previous?.scope,kind:source?.kind??'text',
    mediaSource:source?.id,mediaApproved:!!source&&b.mediaApproved===true,clip,author,license,
    mediaId:source?.mediaId,imagePath:source?.imagePath,techniqueId:source?.techniqueId,
    prompt:field(b.prompt,1000),options:options as Question['options'],answer:field(b.answer,500),
    explanation:field(b.explanation,2000),reference:field(b.reference,500)
  };
  check(revised.options.includes(revised.answer),'Remova espaços extras da alternativa correta.');
  if(publish){
    await db.query(`insert into jq_bank(id,question,archived) values($1,$2,$3)
      on conflict(id) do update set question=$2,archived=$3`,[key,revised,b.archived===true]);
    await db.query('delete from jq_editorial where id=$1',[key]);
  }else{
    await db.query(`insert into jq_editorial(id,question,author) values($1,$2,$3)
      on conflict(id) do update set question=$2,author=$3,updated_at=now()`,[key,revised,actor]);
  }
  await audit(db,actor,(publish?'Atualizou questão ':'Salvou rascunho ')+key+' · v'+revised.version);
}
