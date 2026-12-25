import express from 'express';
import type {ErrorRequestHandler} from 'express';
import type {Pool} from 'pg';
import {administration} from './admin';
import {classroom} from './classes';
import {accountRoutes,type Delivery} from './accounts';
import {attemptRoutes} from './attempts';
import {visitorPractice} from './practice';
import {HttpError} from './validation';
import {rateLimit} from 'express-rate-limit';
import {apiRequestsPerMinute,requestIpKey} from './limits';

export function createApp(pool: Pool, frontendOrigin: string,deliver?:Delivery,publicRelease=false) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req,res,next)=>{
    res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"});
    next();
  });
  let windowStart=Date.now(),limited=0,unavailable=0;
  app.use((_req,res,next)=>{
    res.once('finish',()=>{
      if(Date.now()-windowStart>=60_000){
        if(limited||unavailable)console.warn('API: respostas de limite/indisponibilidade no intervalo.',{limited,unavailable});
        windowStart=Date.now();limited=0;unavailable=0;
      }
      if(res.statusCode===429)limited++;
      if(res.statusCode===503)unavailable++;
    });
    next();
  });
  app.get('/healthz', (_req, res) => res.set({
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': frontendOrigin,
  }).sendStatus(200));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.vary('Origin');
    if (req.get('Origin') === frontendOrigin) {
      res.set('Access-Control-Allow-Origin', frontendOrigin);
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
    }
    next();
  });
  // Bound requests from each IP before parsing a body or looking up a session.
  // The account-specific and sensitive-route limits remain in effect.
  app.use('/api',rateLimit({
    windowMs:60_000,limit:apiRequestsPerMinute,standardHeaders:'draft-8',legacyHeaders:false,
    keyGenerator:requestIpKey,
    message:{error:'Muitas solicitações. Tente novamente em um minuto.'}
  }),express.json({limit: '24kb'}),accountRoutes(pool,deliver),visitorPractice(pool),attemptRoutes(pool,publicRelease),classroom(pool),administration(pool));
  app.use((_req, _res, next) => next(new HttpError(404, 'Rota não encontrada.')));
  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({error: error.message});
    } else if(error.code==='22023'){
      res.status(409).json({error:'O acesso mudou ou está suspenso. Atualize a página.'});
    } else if(error.code==='42501'){
      res.status(403).json({error:'Acesso negado.'});
    } else if (error.code === '23505') {
      res.status(409).json({error: 'Usuário ou e-mail já está em uso.'});
    } else if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      res.status(error.status).json({error: 'Corpo da requisição inválido.'});
    } else {
      console.error('Falha interna na API.', typeof error.code === 'string' && /^[A-Z0-9]{5}$/.test(error.code) ? error.code : '');
      res.status(500).json({error: 'Não foi possível concluir a operação.'});
    }
  };
  app.use(handleError);
  return app;
}
