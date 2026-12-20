import express from 'express';
import type {ErrorRequestHandler} from 'express';
import type {Pool} from 'pg';
import {administration} from './admin';
import {classroom} from './classes';
import {accountRoutes,type Delivery} from './accounts';
import {attemptRoutes} from './attempts';
import {visitorPractice} from './practice';
import {HttpError} from './validation';

export function createApp(pool: Pool, frontendOrigin: string,deliver?:Delivery) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/healthz', (_req, res) => res.set('Cache-Control', 'no-store').sendStatus(200));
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
  app.use('/api', express.json({limit: '24kb'}), accountRoutes(pool,deliver), visitorPractice(pool),attemptRoutes(pool),classroom(pool),administration(pool));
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
