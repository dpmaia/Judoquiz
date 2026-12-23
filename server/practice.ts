import {randomUUID} from 'node:crypto';
import {Router} from 'express';
import {rateLimit} from 'express-rate-limit';
import type {Pool} from 'pg';
import type {Question} from '../src/domain';
import {drawQuestions,eligible} from '../src/quiz';
import {catalog,visible} from './attempts';
import {HttpError,object,simulation} from './validation';
import {transaction} from './db';
import {requestIpKey} from './limits';

type Round={deck:Question[];expires:number;answers:Map<string,string>;participant:string};
export function practiceCapacity(rounds:Map<string,Pick<Round,'expires'|'participant'>>,participant:string,now=Date.now()){
  let owned=0;
  for(const [id,round] of rounds){
    if(round.expires<=now)rounds.delete(id);
    else if(round.participant===participant)owned++;
  }
  if(owned>=20)throw new HttpError(429,'Muitas rodadas abertas. Aguarde o vencimento de uma delas.');
  if(rounds.size>=500)throw new HttpError(503,'Tente iniciar a rodada mais tarde.');
}

// Visitors retain local results. No accounts, sessions or marks are created.
export function visitorPractice(pool:Pool){
  const routes=Router();
  const rounds=new Map<string,Round>();
  const limit=rateLimit({windowMs:60000,limit:120,legacyHeaders:false,keyGenerator:requestIpKey,
    message:{error:'Muitas solicitações. Tente novamente em um minuto.'}});
  routes.post(['/practice','/practice/availability'],limit,async(req,res)=>{
    const config=simulation(req.body);
    const availability=req.path.endsWith('/availability');
    const participant=requestIpKey(req);
    if(!availability)practiceCapacity(rounds,participant);
    const bank=eligible(config,await transaction(pool,catalog));
    if(availability){res.json({count:bank.length});return}
    if(!bank.length||req.body.available!==bank.length)throw new HttpError(409,'Confira novamente a quantidade disponível.');
    practiceCapacity(rounds,participant);
    const deck=drawQuestions(bank,config.count);
    const id=randomUUID();
    rounds.set(id,{deck,answers:new Map(),expires:Date.now()+3600000,participant});
    res.status(201).json({id,questions:visible(deck)});
  });
  routes.patch('/practice/:id',limit,(req,res)=>{
    const {questionId,selected}=object(req.body,['questionId','selected']);
    const round=rounds.get(String(req.params.id));
    if(!round||round.expires<=Date.now()){
      rounds.delete(String(req.params.id));
      throw new HttpError(410,'Rodada de visitante encerrada. Inicie outra rodada.');
    }
    const question=round.deck.find(q=>q.id===questionId);
    if(!question||typeof selected!=='string'||!question.options.includes(selected))throw new HttpError(400,'Resposta inválida.');
    const previous=round.answers.get(question.id);
    if(previous&&previous!==selected)throw new HttpError(409,'Resposta já registrada.');
    round.answers.set(question.id,selected);
    const {answer,explanation,reference}=question;
    res.json({correction:{answer,explanation,reference}});
  });
  return routes;
}
