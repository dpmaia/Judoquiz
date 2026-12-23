import {Router} from 'express';
import type {Pool} from 'pg';
import type {Account, Question} from '../src/domain';
import {applyScore} from '../src/progression';
import {drawQuestions,eligible,questionMedia} from '../src/quiz';
import {authenticate,reauthorize} from './accounts';
import {transaction} from './db';
import {HttpError, object, simulation, uuid} from './validation';
import {accountLimit} from './limits';
import {manifest,approvedSource} from '../scripts/release-policy';

import type {PoolClient} from 'pg';
import {questions} from '../src/content';

export async function catalog(db:PoolClient){
  const {rows}=await db.query('select * from jq_bank');
  const overrides=new Map(rows.map(r=>[r.id,r]));
  const bank=new Map(questions.map(q=>[q.id,q]));
  for(const [id,row] of overrides){
    if(row.archived)bank.delete(id);
    else bank.set(id,row.question);
  }
  return [...bank.values()];
}
function playback(question:Question){
  const item=questionMedia(question);
  return item?{...item,id:'clip'}:undefined;
}
export function visible(deck:Question[]){
  return deck.map(q=>{
    const {id,options,prompt,kind,category,introducedAt,scope}=q;
    const imagePath=q.imagePath?'/api/illustrations/'+questions.findIndex(v=>v.imagePath===q.imagePath):undefined;
    return {id,options,prompt,kind,category,introducedAt,scope,clip:playback(q),imagePath};
  });
}
export function gradeAnswers(deck: Question[], submitted: unknown) {
  if (!Array.isArray(submitted) || submitted.length !== deck.length) {
    throw new HttpError(400, 'Envie uma resposta por questão.');
  }
  const selections = new Map(submitted.map(item => {
    const {questionId, selected} = object(item, ['questionId', 'selected']);
    return [questionId, selected];
  }));
  return deck.map(question => {
    const selected = selections.get(question.id);
    if (typeof selected !== 'string' || !question.options.includes(selected)) {
      throw new HttpError(400, 'Resposta inválida para a questão.');
    }
    return {questionId: question.id, selected, correct: selected === question.answer};
  });
}


type Row = Record<string,any>;
export function openView(row:Row){
  return {id:row.id,config:row.config,questions:visible(row.deck),answers:row.answers,deadline:row.deadline};
}
export const reviewLockedSQL=`case when coalesce(t.config->>'activity','')='' then false
  when t.config->>'review'='never' then true
  when t.config->>'review'='close' and a.status='published' then coalesce((t.config->>'end')::timestamptz>clock_timestamp(),false)
  else false end`;
function view(row:Row){
  const {result,deck,feedback}=row;
  if(row.review_locked)return {...result,responses:[],locked:true,feedback};
  return {...result,deck:deck.map(({license:_license,...q}:Question)=>q.mediaId?{...q,clip:playback(q)}:q),feedback};
}
const joined=`select t.*,a.status,clock_timestamp() as server_time,${reviewLockedSQL} as review_locked from judoquiz_attempts t left join jq_activities a on a.id=t.activity_id `;
export async function finalize(db:PoolClient,accountId:string,id:string,body?:unknown,force=false){
  const {rows:[account]}=await db.query('select score,grade_id from judoquiz_accounts where id=$1 for update',[accountId]);
  const {rows:[row]}=await db.query(joined+'where t.id=$1 and t.account_id=$2 for update of t',[id,accountId]);
  if(!account||!row) throw new HttpError(404,'Tentativa não encontrada.');
  if(row.result)return view(row);
  const {deck,config,answers}=row;
  const expired=!!row.deadline && row.deadline<=row.server_time || (!row.deadline && config.official && row.server_time.getTime()-row.seen.getTime()>=86490000);
  if(!force&&!expired&&body===undefined)return;
  const responses=expired||force ? deck.map((q:Question)=>({questionId:q.id,selected:answers[q.id]??'',correct:answers[q.id]===q.answer}))
    : gradeAnswers(deck,object(body,['answers']).answers);
  if(!expired&&!force&&config.official&&responses.some((v:{questionId:string;selected:string})=>answers[v.questionId]&&answers[v.questionId]!==v.selected))
    throw new HttpError(409,'Uma resposta já foi registrada. Retome a rodada na conta.');
  const correct=responses.filter((r:{correct:boolean})=>r.correct).length;
  const wrong=deck.length-correct;
  const change=applyScore(account.score,account.grade_id,config.official===true?config.gradeId:'',correct,wrong);
  const date=row.server_time.toISOString();
  row.result={id,date,config,responses,correct,wrong,expired,seconds:Math.floor((row.server_time.getTime()-row.created_at.getTime())/1000),...change};
  if(config.official)await db.query('update judoquiz_accounts set score=$1,grade_id=$2 where id=$3',[change.score,change.gradeId,accountId]);
  await db.query('update judoquiz_attempts set completed_at=$1,result=$2 where id=$3',[date,row.result,id]);
  return view(row);
}
export async function expire(pool:Pool,only?:string){
  await pool.query(`update judoquiz_attempts set deadline=seen+interval '24 hours 90 seconds'
    where ($1::uuid is null or account_id=$1) and completed_at is null and deadline is null and config @> '{"official":true}' and seen<=now()-interval '90 seconds'`,[only]);
  const {rows}=await pool.query('select account_id,id from judoquiz_attempts where ($1::uuid is null or account_id=$1) and completed_at is null and deadline<=now() order by deadline limit 100',[only]);
  for(const row of rows)await transaction(pool,db=>finalize(db,row.account_id,row.id));
}
export function attemptRoutes(pool:Pool,publicRelease=false){
  const routes=Router();
  const assets=publicRelease?manifest().approved:undefined;
  routes.get('/illustrations/:index',(req,res)=>{
    const path=questions[Number(req.params.index)]?.imagePath;
    if(!path)throw new HttpError(404,'Imagem indisponível.');
    if(assets){
      const approved=assets.find(item=>item.path===path.slice(1));
      if(!approved)throw new HttpError(404,'Imagem indisponível.');
      res.type(path.slice(path.lastIndexOf('.'))).send(approvedSource(process.cwd(),approved));return;
    }
    res.sendFile(path.slice(1),{root:'public'});
  });
  routes.use('/attempts',authenticate(pool),accountLimit());
  routes.post('/attempts/availability',async(req,res)=>{
    const config=simulation(req.body);
    const bank=await transaction(pool,catalog);
    res.json({count:eligible(config,bank).length});
  });
  routes.post('/attempts',async(req,res)=>{
    const config=simulation(req.body);
    const {id}=res.locals.account as Account;
    const attempt=await transaction(pool,async db=>{
      const user=await reauthorize(db,req,id,{lock:'update'});
      const official=config.mode==='simulado'&&user.gradeId===config.gradeId;
      if(official&&(config.categories.length||!config.cumulative))throw new HttpError(400,'O simulado oficial inclui todo o conteúdo obrigatório.');
      const {rows}=await db.query("select config from judoquiz_attempts where account_id=$1 and completed_at is null and activity_id is null limit 100",[id]);
      if(rows.length>=100||official&&rows.some(r=>r.config.official))throw new HttpError(409,'Retome a rodada aberta na sua conta.');
      const bank=eligible(config,await catalog(db));
      if(!bank.length)throw new HttpError(400,'Nenhuma questão disponível.');
      if(bank.length<config.count && req.body.available!==bank.length)throw new HttpError(409,'Disponíveis apenas '+bank.length+' questões. Atualize a seleção.');
      const deck=drawQuestions(bank,config.count);
      const result=await db.query('insert into judoquiz_attempts(account_id,config,deck) values($1,$2,$3) returning *',[id,{...config,program:'FMJ · art. 8º · V1',official},JSON.stringify(deck)]);
      return openView(result.rows[0]);
    });
    res.status(201).json(attempt);
  });
  routes.get('/attempts/open',async(_,res)=>{
    const {rows}=await pool.query('select id,config,answers,deck,coalesce(deadline,case when config @> \'{"official":true}\' and seen<=now()-interval \'90 seconds\' then seen+interval \'24 hours 90 seconds\' end) deadline from judoquiz_attempts where account_id=$1 and completed_at is null order by created_at desc',[res.locals.account.id]);
    res.json(rows.map(openView));
  });
  routes.patch('/attempts/:id',async(req,res)=>{
    const {questionId,selected,pause}=object(req.body,['questionId','selected','pause']);
    const id=req.params.id;
    if(!uuid(id))throw new HttpError(400,'Tentativa inválida.');
    const result=await transaction(pool,async db=>{
      const user=res.locals.account.id;
      await reauthorize(db,req,user,{lock:'update'});
      if(await finalize(db,user,id))return null;
      const {rows:[r]}=await db.query('select * from judoquiz_attempts where id=$1',[id]);
      if(pause&&r.config.activity&&!r.config.pause)throw new HttpError(403,'Pausa indisponível.');
      if(questionId!==undefined){
        if(typeof selected!=='string'||typeof questionId!=='string'||!r.deck.some((q:Question)=>q.id===questionId&&q.options.includes(selected)))throw new HttpError(400,'Resposta inválida.');
        if(r.config.official&&r.answers[questionId]&&r.answers[questionId]!==selected)
          throw new HttpError(409,'Resposta já registrada. Retome a rodada na conta.');
        r.answers[questionId]=selected;
      }
      const saved=(await db.query(`update judoquiz_attempts set answers=$2,seen=now(),
        deadline=coalesce(deadline,case when not (config @> '{"official":true}') then null when seen<=now()-interval '90 seconds' then seen+interval '24 hours 90 seconds'
        when $3 then now()+interval '24 hours' end) where id=$1 returning deadline`,[id,r.answers,pause===true])).rows[0];
      if(!r.config.activity&&questionId){
        const {answer,explanation,reference}=r.deck.find((q:Question)=>q.id===questionId);
        saved.correction={answer,explanation,reference};
      }
      return saved;
    });
    if(!result)throw new HttpError(409,'Tentativa encerrada. Consulte o histórico.');
    res.json(result);
  });
  routes.get('/attempts',async(_,res)=>{
    const {rows}=await pool.query(joined+'where t.account_id=$1 and completed_at is not null order by completed_at desc limit 100',[res.locals.account.id]);
    res.json(rows.map(r=>{const {deck,...summary}=view(r);return summary}));
  });
  routes.get('/attempts/:id',async(req,res)=>{
    const {rows:[row]}=await pool.query(joined+'where t.id=$1 and t.account_id=$2 and completed_at is not null',[uuid(req.params.id)?req.params.id:null,res.locals.account.id]);
    if(!row)throw new HttpError(404,'Simulado não encontrado.');
    res.json(view(row));
  });
  routes.post('/attempts/:id/finish',async(req,res)=>{
    if(!uuid(req.params.id))throw new HttpError(404,'Simulado não encontrado.');
    res.json(await transaction(pool,async db=>{
      await reauthorize(db,req,res.locals.account.id,{lock:'update'});
      return finalize(db,res.locals.account.id,req.params.id,req.body??{});
    }));
  });
  return routes;
}
