import {grades,media,questions,requirements} from './content';
import {whiteBelt} from './progression';
import type {Category,Question,QuizConfig,Response,Result} from './domain';

export function shuffle<T>(items:T[],random=Math.random):T[]{
  const copy=[...items];
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}

export function eligible(config:QuizConfig,bank:Question[]=questions):Question[]{
  const gradeId=config.gradeId===whiteBelt.id?grades[0].id:config.gradeId;
  const grade=grades.find(g=>g.id===gradeId);
  if(!grade)return [];
  const allowed=new Set(grades.filter(g=>config.cumulative?g.order<=grade.order:g.id===grade.id).map(g=>g.id));
  const requirementIds=new Set(requirements.filter(r=>allowed.has(r.gradeId)).map(r=>r.id));
  return bank.filter(q=>allowed.has(q.introducedAt)&&requirementIds.has(q.requirementId)
    &&(config.mode==='treino'||q.scope!=='supplemental')
    &&(!config.categories.length||config.categories.includes(q.category)));
}

export function shuffleOptions(q:Question,random=Math.random):Question{
  return {...q,options:shuffle(q.options,random) as Question['options']};
}

export function drawQuestions(bank:Question[],count:number,random=Math.random):Question[]{
  return shuffle(bank,random).slice(0,count).map(q=>shuffleOptions(q,random));
}

export function prepare(config:QuizConfig,random=Math.random):Question[]{
  return drawQuestions(eligible(config),config.count,random);
}

export function score(config:QuizConfig,responses:Response[],date=new Date().toISOString()):Result{
  const correct=responses.filter(r=>r.correct).length;
  return {id:`${date}-${Math.random().toString(36).slice(2,8)}`,date,config,responses,correct,wrong:responses.length-correct};
}

const key='judo-quiz-results-v1';
export function loadResults():Result[]{
  try{
    const raw=localStorage.getItem(key);
    const parsed=raw?JSON.parse(raw):[];
    return Array.isArray(parsed)?parsed:[];
  }catch{return []}
}
export function saveResult(result:Result):void{
  localStorage.setItem(key,JSON.stringify([result,...loadResults()].slice(0,100)));
}

export function indexQuestions(deck:Question[]){
  const index=new Map<string,Question>();
  for(const q of deck)if(!index.has(q.id))index.set(q.id,q);
  return index;
}

const clips=new Map(media.map(item=>[item.id,item]));
export function questionMedia({clip,mediaId}:Question){
  return clip??(mediaId===undefined?undefined:clips.get(mediaId));
}

const catalog=indexQuestions(questions);
export function categoryBreakdown(result:Result){
  const rows=new Map<Category,{correct:number;total:number}>();
  const snapshot=result.deck&&indexQuestions(result.deck);
  for(const {questionId,correct} of result.responses){
    const q=snapshot?.get(questionId)??catalog.get(questionId);
    if(!q)continue;
    const row=rows.get(q.category)??{correct:0,total:0};
    row.total++;
    if(correct)row.correct++;
    rows.set(q.category,row);
  }
  return [...rows].map(([category,row])=>({category,...row}));
}
