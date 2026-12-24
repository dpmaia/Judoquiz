import {rateLimit,ipKeyGenerator} from 'express-rate-limit';
import {isIP} from 'node:net';
import type {Request} from 'express';
import {HttpError} from './validation';
import {directoryPageSize} from '../src/domain';

export const apiRequestsPerMinute=600;

export function requestIpKey(req:Request){
  // The Render public edge validates this header. Never resolve the rate
  // limit from X-Forwarded-For, which can be supplied by callers.
  const client=req.app.get('clientIpHeader')==='cf-connecting-ip'?req.get('cf-connecting-ip'):undefined;
  const address=client&&isIP(client)?client:req.socket.remoteAddress;
  return ipKeyGenerator(address??'unknown');
}

export function accountLimit(limit=120){
  return rateLimit({windowMs:60_000,limit,standardHeaders:'draft-8',legacyHeaders:false,
    keyGenerator:(_req,res)=>String(res.locals.account.id),
    message:{error:'Muitas solicitações. Tente novamente em um minuto.'}});
}

export const pageSize=directoryPageSize;
export function pageOffset(value:unknown){
  if(value===undefined)return 0;
  if(typeof value!=='string'||!/^\d{1,7}$/.test(value))throw new HttpError(400,'Página inválida.');
  return Number(value);
}
