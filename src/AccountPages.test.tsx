import {StrictMode} from 'react';
import {fireEvent, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach, expect, it, vi} from 'vitest';
import {AccountListPage, AccountPage} from './AccountPages';
import type {Account} from './domain';

const {api, useAccount, warmUpApi} = vi.hoisted(() => ({api: vi.fn(), useAccount: vi.fn(), warmUpApi: vi.fn()}));
vi.mock('./accountApi', () => ({accountsEnabled: true, api, useAccount, warmUpApi}));
const profile: Account = {id: '1', username: 'judoca', email: 'judoca@example.test', role: 'user', gradeId: 'branca', score: 0};

beforeEach(() => {
  api.mockReset();
  warmUpApi.mockReset();
  useAccount.mockReturnValue({account: profile, token: 'test-token', checking: false});
});

it.each([
  ['/conta', 'Entrar', 'Entrando…', '/sessions'],
  ['/conta?criar=1', 'Criar conta', 'Criando conta…', '/accounts'],
])('antecipa a chamada e indica o envio em %s', async (path, label, busy, endpoint) => {
  useAccount.mockReturnValue({account: null, checking: false});
  warmUpApi.mockReturnValue(new Promise(() => {}));
  api.mockRejectedValue(new Error('Falha ao enviar'));
  render(<StrictMode><MemoryRouter initialEntries={[path]}><AccountPage/></MemoryRouter></StrictMode>);
  expect(warmUpApi).toHaveBeenCalledTimes(1);
  const button = screen.getByRole('button', {name: label}) as HTMLButtonElement;
  fireEvent.submit(button.form!);
  expect(api).toHaveBeenCalledWith(endpoint, null, 'POST', expect.any(Object));
  expect(button.disabled).toBe(true);
  expect(button.textContent).toBe(busy);
  expect((await screen.findByRole('alert')).textContent).toBe('Falha ao enviar');
  expect(button.disabled).toBe(false);
  expect(button.textContent).toBe(label);
});

it('dispensa a chamada de inicialização ao abrir uma conta autenticada', () => {
  render(<MemoryRouter initialEntries={['/conta?seguranca']}><AccountPage/></MemoryRouter>);
  expect(warmUpApi).not.toHaveBeenCalled();
});

it('bloqueia a tela administrativa e evita a consulta para contas comuns', () => {
  render(<MemoryRouter><AccountListPage admin/></MemoryRouter>);
  expect(screen.getByRole('alert').textContent).toContain('Acesso restrito');
  expect(api).not.toHaveBeenCalled();
});

it('lista as contas retornadas para administradores', async () => {
  useAccount.mockReturnValue({account: {...profile, role: 'admin'}, token: 'test-token', checking: false});
  api.mockResolvedValue([profile]);
  render(<MemoryRouter><AccountListPage admin/></MemoryRouter>);
  expect(await screen.findByRole('rowheader', {name: 'judoca'})).toBeTruthy();
  expect(screen.queryByRole('cell', {name: 'Branca'})).toBeNull();
  expect(api).toHaveBeenCalledWith('/admin/accounts', 'test-token');
});

it('inclui as duas extremidades do dia local no histórico', async () => {
  const dates=['2026-12-15T23:59:59.999','2026-12-16T00:00:00','2026-12-16T23:59:59.999','2026-12-17T00:00:00'];
  api.mockResolvedValue(dates.map((date,id)=>({
    id:String(id),date:new Date(date).toISOString(),config:{gradeId:'branca',mode:'treino'},correct:1,wrong:0,scoreDelta:0
  })));
  render(<MemoryRouter initialEntries={['/historico?de=2026-12-16&ate=2026-12-16']}><AccountListPage/></MemoryRouter>);
  const links=await screen.findAllByRole('link',{name:/Treino livre/});
  expect(links.map(link=>link.getAttribute('href'))).toEqual(['/resultado/1','/resultado/2']);
});
