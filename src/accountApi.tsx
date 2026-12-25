import {createContext, useContext, useEffect, useState} from 'react';
import type {ReactNode} from 'react';
import type {Account} from './domain';

const base = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
export const accountsEnabled = Boolean(base);
const sessionKey = 'judoquiz-session';

export async function warmUpApi() {
  if (!base) return;
  try {
    await fetch(base + '/healthz', {cache: 'no-store', redirect: 'error'});
  } catch {
    // O formulário pode ser enviado mesmo se a API ainda estiver iniciando.
  }
}

export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function api<T>(path: string, token?: string | null, method = 'GET', body?: unknown): Promise<T> {
  let response: globalThis.Response;
  try {
    response = await fetch(base + '/api' + path, {
      method,
      headers: {
        ...(body === undefined ? {} : {'Content-Type': 'application/json'}),
        ...(token ? {Authorization: 'Bearer ' + token} : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
    });
  } catch {
    throw new ApiError(0, 'API indisponível. Verifique a conexão e tente novamente.');
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, body?.error ?? 'Não foi possível concluir a operação.');
  }
  return response.status === 204 ? undefined as T : response.json();
}

const Session = createContext({
  token: null as string | null, account: null as Account | null, checking: false, error: '',
  signIn: (_token: string, _account: Account) => {}, signOut: () => {},
  logout: async () => {}, logoutWarning:'',
  setAccount: (_account: Account) => {}, retry: () => {},
  setPhoto: (_accountId: string, _photo: string) => {},
});

export const useAccount = () => useContext(Session);

export function AccountProvider({children}: {children: ReactNode}) {
  const [token, setToken] = useState<string|null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [checking, setChecking] = useState(Boolean(token));
  const [error, setError] = useState('');
  const [logoutWarning,setLogoutWarning]=useState('');
  const [revision, setRevision] = useState(0);
  useEffect(()=>{try{sessionStorage.removeItem(sessionKey)}catch{/* Storage may be disabled. */}},[]);
  useEffect(() => {
    if (!token) return;
    let active = true;
    api<Account>('/me', token).then(profile => {
      if (active) setAccount(profile);
    }).catch((err: ApiError) => {
      if (!active) return;
      if (err.status === 401) {
        setToken(null);
        setAccount(null);
      } else setError(err.message);
    }).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [token, revision]);

  function clearSession(){
    setToken(null);setAccount(null);setError('');setChecking(false);
  }
  return <Session.Provider value={{token, account, checking, error, setAccount,logoutWarning,
    setPhoto(accountId, photo) {
      setAccount(current => current?.id === accountId ? {...current, photo} : current);
    },
    signIn(nextToken, profile) {
      setToken(nextToken);
      setAccount(profile);
      setError('');
      setLogoutWarning('');
    },
    signOut() {
      clearSession();setLogoutWarning('');
    },
    async logout(){
      let warning='';
      try{if(token)await api('/sessions/current',token,'DELETE')}
      catch{warning='Você saiu neste navegador, mas a revogação no servidor não foi confirmada. A sessão restante expira automaticamente.'}
      finally{clearSession();setLogoutWarning(warning)}
    },
    retry() {
      setError('');
      setChecking(true);
      setRevision(value => value + 1);
    },
  }}>{children}</Session.Provider>;
}
