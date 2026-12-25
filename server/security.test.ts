// @vitest-environment node
import {expect,it,vi} from 'vitest';
import type {Pool,PoolClient} from 'pg';
import type {Request} from 'express';
import {once} from 'node:events';
import {reauthorize,sessionHours} from './accounts';
import {apiRequestsPerMinute,pageOffset,requestIpKey} from './limits';
import {practiceCapacity} from './practice';
import {createApp} from './app';

const actor={id:'actor',role:'admin'};
const req={get:()=>`Bearer ${'a'.repeat(64)}`} as unknown as Request;
const client=(account:unknown,sessionCount:number)=>{
  const query=vi.fn().mockResolvedValueOnce({rows:account?[account]:[]}).mockResolvedValueOnce({rowCount:sessionCount});
  return {db:{query} as unknown as PoolClient,query};
};

it('revalida identidade e sessão após obter o bloqueio de autorização',async()=>{
  const {db,query}=client(actor,1);
  await expect(reauthorize(db,req,'actor',{admin:true})).resolves.toEqual(actor);
  expect(query.mock.calls[0][0]).toContain('for share');
  expect(query.mock.calls[1][0]).toContain('expires_at>clock_timestamp()');
  expect(query.mock.calls[1][1][1]).not.toBe('a'.repeat(64));
  await expect(reauthorize(client({...actor,role:'user'},1).db,req,'actor',{admin:true})).rejects.toMatchObject({status:403});
  await expect(reauthorize(client(actor,0).db,req,'actor',{admin:true})).rejects.toMatchObject({status:401});
  await expect(reauthorize(client(null,0).db,req,'actor',{admin:true})).rejects.toMatchObject({status:401});
  expect(sessionHours('admin')).toBe(1);
  expect(sessionHours('user')).toBe(8);
});

it('reserva capacidade por participante, permite outros e remove rodadas vencidas',()=>{
  const rounds=new Map(Array.from({length:20},(_,i)=>[String(i),{participant:'p',expires:1000}]));
  expect(()=>practiceCapacity(rounds,'p',999)).toThrow(/Muitas rodadas/);
  expect(()=>practiceCapacity(rounds,'other',999)).not.toThrow();
  expect(()=>practiceCapacity(rounds,'p',1000)).not.toThrow();
  expect(rounds.size).toBe(0);
  for(let i=0;i<500;i++)rounds.set(String(i),{participant:String(i),expires:2000});
  expect(()=>practiceCapacity(rounds,'other',1000)).toThrow(/mais tarde/);
  expect(()=>practiceCapacity(rounds,'other',2000)).not.toThrow();
});

it('valida o deslocamento de diretórios',()=>{
  expect(pageOffset(undefined)).toBe(0);
  expect(pageOffset('50')).toBe(50);
  for(const value of ['-1','1.5','1e3','50000000',['50']])expect(()=>pageOffset(value)).toThrow();
});

it('aplica cabeçalhos de proteção e permite CORS somente à origem configurada',async()=>{
  const pool={query:vi.fn()} as unknown as Pool;
  const origin='https://frontend.example.test';
  const server=createApp(pool,origin).listen(0,'127.0.0.1');
  try{
    await once(server,'listening');
    const address=server.address();
    if(!address||typeof address==='string')throw Error('Servidor de teste indisponível.');
    const base='http://127.0.0.1:'+address.port;
    const health=await fetch(base+'/healthz');
    expect(health.status).toBe(200);
    expect(health.headers.get('access-control-allow-origin')).toBe(origin);
    expect(health.headers.get('x-content-type-options')).toBe('nosniff');
    expect(health.headers.get('x-frame-options')).toBe('DENY');
    expect(health.headers.get('referrer-policy')).toBe('no-referrer');
    expect(health.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(health.headers.get('x-powered-by')).toBeNull();
    const allowed=await fetch(base+'/api/me',{method:'OPTIONS',headers:{Origin:origin}});
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('access-control-allow-origin')).toBe(origin);
    expect(allowed.headers.get('access-control-allow-credentials')).toBeNull();
    expect(allowed.headers.get('cache-control')).toBe('no-store');
    const denied=await fetch(base+'/api/me',{method:'OPTIONS',headers:{Origin:'https://other.example.test'}});
    expect(denied.headers.get('access-control-allow-origin')).toBeNull();
    expect(pool.query).not.toHaveBeenCalled();
  }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
});

it('limita IP antes de consultar sessões no banco',async()=>{
  const query=vi.fn().mockResolvedValue({rows:[]});
  const pool={query} as unknown as Pool;
  const server=createApp(pool,'https://frontend.example.test').listen(0,'127.0.0.1');
  try{
    await once(server,'listening');
    const address=server.address();
    if(!address||typeof address==='string')throw Error('Servidor de teste indisponível.');
    const url='http://127.0.0.1:'+address.port;
    const authorize={Authorization:'Bearer '+'a'.repeat(64)};
    for(let i=0;i<apiRequestsPerMinute;i++){
      const response=await fetch(url+'/api/me',{headers:authorize});
      expect(response.status).toBe(401);
      await response.arrayBuffer();
    }
    expect(query).toHaveBeenCalledTimes(apiRequestsPerMinute);
    const blocked=await fetch(url+'/api/me',{headers:authorize});
    expect(blocked.status).toBe(429);
    await blocked.arrayBuffer();
    expect(query).toHaveBeenCalledTimes(apiRequestsPerMinute);
    const health=await fetch(url+'/healthz');
    expect(health.status).toBe(200);
    await health.arrayBuffer();
  }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
});

it('ignora cabeçalhos de encaminhamento no modo direto e valores inválidos no edge',()=>{
  const request=(header:string|undefined,edge:boolean)=>({
    app:{get:()=>edge?'cf-connecting-ip':undefined},
    get:()=>header,
    socket:{remoteAddress:'192.0.2.1'}
  }) as unknown as Request;
  expect(requestIpKey(request('198.51.100.20',false))).toBe('192.0.2.1');
  expect(requestIpKey(request('198.51.100.20',true))).toBe('198.51.100.20');
  expect(requestIpKey(request('198.51.100.20, 203.0.113.1',true))).toBe('192.0.2.1');
  expect(requestIpKey(request(undefined,true))).toBe('192.0.2.1');
});

it('mantém a partição de limite do cliente validado apesar de X-Forwarded-For forjado',async()=>{
  const query=vi.fn();
  const app=createApp({query} as unknown as Pool,'https://frontend.example.test');
  app.set('clientIpHeader','cf-connecting-ip');
  const server=app.listen(0,'127.0.0.1');
  try{
    await once(server,'listening');
    const address=server.address();
    if(!address||typeof address==='string')throw Error('Servidor de teste indisponível.');
    const url='http://127.0.0.1:'+address.port+'/api/accounts';
    const attempt=async(client:string,spoof:string)=>{
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',
        'CF-Connecting-IP':client,'X-Forwarded-For':spoof},body:'{}'});
      expect(response.status).toBe(400);
      await response.arrayBuffer();
      return response.headers.get('ratelimit-policy');
    };
    const first=await attempt('198.51.100.20','203.0.113.1');
    const second=await attempt('198.51.100.20','203.0.113.2');
    const other=await attempt('198.51.100.21','203.0.113.1');
    expect(first).toContain('pk=');
    expect(second).toBe(first);
    expect(other).not.toBe(first);
    expect(query).not.toHaveBeenCalled();
  }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
