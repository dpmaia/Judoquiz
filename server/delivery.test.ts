// @vitest-environment node
import {it,expect} from 'vitest';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {recoveryDelivery} from './delivery';

it('só habilita a recuperação com remetente e chave válidos',()=>{
  expect(recoveryDelivery({})).toBeUndefined();
  expect(()=>recoveryDelivery({JUDOQUIZ_EMAIL_FROM:'app@example.test'})).toThrow();
  expect(()=>recoveryDelivery({JUDOQUIZ_RESEND_KEY:'invalid',JUDOQUIZ_EMAIL_FROM:'x'})).toThrow();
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
