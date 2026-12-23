import {act,renderHook,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AccountProvider,useAccount} from './accountApi';
import type {Account} from './domain';

const account:Account={id:'1',username:'test',email:'test@example.test',role:'admin',gradeId:'branca',score:0};
const token='a'.repeat(64);
beforeEach(()=>sessionStorage.clear());
afterEach(()=>vi.unstubAllGlobals());

it('apaga sessão legada e mantém novo token somente em memória; confirma logout remoto',async()=>{
  sessionStorage.setItem('judoquiz-session','old');
  const fetch=vi.fn().mockImplementation(async(url:string)=>url.endsWith('/me')?
    new Response(JSON.stringify(account),{status:200}):new Response(null,{status:204}));
  vi.stubGlobal('fetch',fetch);
  const {result,unmount}=renderHook(()=>useAccount(),{wrapper:AccountProvider});
  expect(result.current.token).toBeNull();
  expect(sessionStorage.getItem('judoquiz-session')).toBeNull();
  act(()=>result.current.signIn(token,account));
  await waitFor(()=>expect(result.current.account).toEqual(account));
  expect(result.current.token).toBe(token);
  expect(sessionStorage.getItem('judoquiz-session')).toBeNull();
  await act(()=>result.current.logout());
  expect(result.current.token).toBeNull();
  expect(result.current.logoutWarning).toBe('');
  expect(fetch.mock.calls.some(([url,opts])=>url.endsWith('/sessions/current')&&opts.headers.Authorization==='Bearer '+token)).toBe(true);
  unmount();
});

it('sai localmente e informa quando não consegue confirmar revogação',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockImplementation(async(url:string)=>{
    if(url.endsWith('/sessions/current'))throw Error('network');
    return new Response(JSON.stringify(account),{status:200});
  }));
  const {result}=renderHook(()=>useAccount(),{wrapper:AccountProvider});
  act(()=>result.current.signIn(token,account));
  await act(()=>result.current.logout());
  expect(result.current.account).toBeNull();
  expect(result.current.token).toBeNull();
  expect(result.current.logoutWarning).toContain('não foi confirmada');
});
