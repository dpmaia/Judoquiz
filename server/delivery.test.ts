// @vitest-environment node
import {it,expect,vi} from 'vitest';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {budgetedDelivery,recoveryDelivery} from './delivery';
import type {Pool} from 'pg';

it('só habilita a recuperação com remetente e chave válidos',()=>{
  expect(recoveryDelivery({})).toBeUndefined();
  expect(()=>recoveryDelivery({JUDOQUIZ_EMAIL_FROM:'app@example.test'})).toThrow();
  expect(()=>recoveryDelivery({JUDOQUIZ_RESEND_KEY:'invalid',JUDOQUIZ_EMAIL_FROM:'x'})).toThrow();
});

it('reserva o orçamento global antes de cada envio e bloqueia a entrega sem saldo',async()=>{
  const query=vi.fn().mockResolvedValueOnce({rows:[{allowed:false}]}).mockResolvedValueOnce({rows:[{allowed:true}]});
  const pool={query} as unknown as Pool;
  const transport=vi.fn(async()=>{});
  const warning=vi.spyOn(console,'warn').mockImplementation(()=>{});
  try {
    expect(budgetedDelivery(pool,undefined)).toBeUndefined();
    const deliver=budgetedDelivery(pool,transport)!;
    await expect(deliver('student@example.test','code','verify')).rejects.toThrow('Limite');
    expect(transport).not.toHaveBeenCalled();
    await deliver('student@example.test','code','recover');
    expect(transport).toHaveBeenCalledWith('student@example.test','code','recover');
    expect(query).toHaveBeenCalledTimes(2);
    expect(query).toHaveBeenCalledWith('select public.jq_reserve_email_delivery() as allowed');
  }finally{warning.mockRestore();}
});

it('envia o código ao transporte HTTP isolado e trata falha do provedor',async()=>{
  const key=randomBytes(24).toString('hex'), code=randomBytes(32).toString('hex');
  let valid=false;
  const server=createServer(async(req,res)=>{
    let body='';
    for await(const chunk of req)body+=chunk;
    const message=JSON.parse(body);
    valid=req.method==='POST'&&req.headers.authorization==='Bearer '+key
      &&message.from==='app@example.test'&&message.to[0]==='student@example.test'
      &&message.text.includes(code)&&message.text.includes('30 minutos');
    res.writeHead(valid?200:503).end(JSON.stringify({id:'ok'}));
  }).listen(0,'127.0.0.1');
  try {
    await once(server,'listening');
    const addr=server.address();
    if(!addr||typeof addr==='string')throw Error();
    const deliver=recoveryDelivery({JUDOQUIZ_RESEND_KEY:key,JUDOQUIZ_EMAIL_FROM:'app@example.test'},
      async(url,options)=>{
        expect(url).toBe('https://api.resend.com/emails');
        expect(options?.redirect).toBe('error');
        return fetch('http://127.0.0.1:'+addr.port,options);
      })!;
    await deliver('student@example.test',code);
    expect(valid).toBe(true);
    await expect(deliver('student@example.test','invalid')).rejects.toThrow('Falha de entrega');
  }finally{server.close()}
});
