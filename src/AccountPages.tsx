import {confirmAction} from './confirmation';
import {useEffect, useRef, useState} from 'react';
import type {FormEvent} from 'react';
import {Profile,StudyProfile,LoginArt,NewPasswordFields,type Row} from './Portal';
import {Link, Navigate,useSearchParams,useNavigate} from 'react-router-dom';
import {accountsEnabled, api, ApiError, useAccount, warmUpApi} from './accountApi';
import type {Account, GradedResult} from './domain';
import {directoryPageSize} from './domain';
import {virtualGrades} from './progression';
import {FlowPage,RowLink} from './FlowPage';

export const beltName = (id: string) => virtualGrades.find(grade => grade.id === id)?.name ?? id;
const currentPassword = <label>Senha atual<input name="currentPassword" type="password" autoComplete="current-password" required/></label>;

function IdentityFields({account,showEmail}: {account?:Account;showEmail:boolean}){
  return <>
    <label>Usuário<input name="username" autoComplete="username" defaultValue={account?.username} required maxLength={32}/></label>
    {showEmail&&<label>E-mail<input name="email" type="email" autoComplete="email" defaultValue={account?.pendingEmail??account?.email} required maxLength={254}/></label>}
  </>;
}

export function AccountPage() {
  const session = useAccount();
  const [params]=useSearchParams();
  const go=useNavigate();
  const [registering, setRegistering] = useState(params.has('criar'));
  const [teacher,chooseTeacher]=useState(false);
  const [owned,impact]=useState<Row[]>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const account = session.account;
  const showAccessForm = accountsEnabled && !account && !session.checking && !session.error;
  const warmedUp = useRef(false);
  useEffect(() => {
    if (showAccessForm && !warmedUp.current) {
      warmedUp.current = true;
      void warmUpApi();
    }
  }, [showAccessForm]);

  async function submit(event: FormEvent<HTMLFormElement>, action: (form: FormData) => Promise<void>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setError('');
    setMessage('');
    try { await action(new FormData(form)); form.reset(); }
    catch (err) { setError((err as Error).message); }
    finally { setPending(false); }
  }

  async function logout() {
    setPending(true);
    setError('');
    try {
      await session.logout();
      chooseTeacher(false);
      setMessage('');
      setDeleting(false);
    } catch (err) { setError((err as Error).message); }
    finally { setPending(false); }
  }

  const errorNotice=(error||session.logoutWarning)&&<p className="wrong-ink" role="alert">{error||session.logoutWarning}</p>;
  if (!accountsEnabled) return <Navigate to="/" replace/>;
  if(account&&!session.checking&&!session.error){
    const security=params.has('seguranca');
    const edit=params.has('editar');
    const content=<>{errorNotice}{message&&<p role="status">{message}</p>}</>;
    const section="ALUNO　 /　 PERFIL E HISTÓRICO";
    if(security||edit)return <FlowPage title={security?'Segurança':'Editar perfil'} section={section} back="/conta"
      subtitle={security?'Confirme sua senha antes de salvar.':'Sua graduação presencial é autodeclarada.'}
      aside={security?<><h2>Sessões</h2><p>A alteração encerra as demais sessões. Use pelo menos 12 caracteres na senha.</p></>:<><h2>Graduação presencial</h2><p>A faixa informada aqui não altera seus pontos no quiz.</p></>}>
      {content}
      {edit&&<StudyProfile/>}
      <form key={security?'password':account.username+account.email} onSubmit={event=>void submit(event,async form=>{
        if(security&&form.get('password')!==form.get('confirm'))throw Error('As senhas não coincidem.');
        const data=security?{password:form.get('password')}:{username:form.get('username'),email:form.get('email')};
        const updated=await api<Account>('/me',session.token,'PATCH',{...data,currentPassword:form.get('currentPassword')});
        session.setAccount(updated);
        setMessage(security?'Senha atualizada.':updated.pendingEmail?'Dados atualizados. Confirme o novo e-mail em Segurança.':'Dados atualizados.');
      })}>
        {edit&&<IdentityFields account={account} showEmail/>}
        {currentPassword}
        {security&&<NewPasswordFields confirmLabel="Confirmar nova senha"/>}
        <button disabled={pending}>{security?'Alterar senha':'Salvar alterações'}</button>
      </form>
      {security&&(!account.emailVerified||account.pendingEmail)&&<>
        <h2>Confirmação de e-mail</h2>
        <p>Confirme {account.pendingEmail??account.email} para habilitar a recuperação de acesso.</p>
        <form onSubmit={event=>void submit(event,async()=>{
          await api('/email/verification',session.token,'POST',{});
          setMessage('Código de confirmação solicitado. Confira sua caixa de e-mail.');
        })}><button disabled={pending}>Enviar código de confirmação</button></form>
        <form onSubmit={event=>void submit(event,async form=>{
          const confirmed=await api<Account>('/email/confirm',session.token,'POST',{code:String(form.get('code')).trim()});
          session.setAccount(confirmed);setMessage('E-mail confirmado.');
        })}>
          <label>Código de confirmação<input name="code" required autoComplete="one-time-code" maxLength={64}/></label>
          <button disabled={pending}>Confirmar e-mail</button>
        </form>
      </>}
      {security&&account.emailVerified&&!account.pendingEmail&&<p>E-mail confirmado para recuperação de acesso.</p>}
      {security&&<Link to="/recuperar">Recuperar acesso →</Link>}
    </FlowPage>;
    return <FlowPage title="Minha conta" section={section} back="/" subtitle={account.username}
      aside={<><h2>Graduação presencial</h2><p>A faixa do dojô é declarada por você. Os pontos no JudoQuiz só alteram a faixa virtual.</p>
      <Link to="/historico">Meu histórico →</Link></>}>
      {content}
      <div className="result-band"><strong>{beltName(account.gradeId)}</strong>{account.score.toLocaleString('pt-BR')} pontos</div>
      <RowLink to="/conta?editar=1" title="Editar perfil" hint="Foto, usuário e faixa presencial"/>
      <RowLink to="/conta?seguranca=1" title="Segurança" hint="Senha e sessões"/>
      {account.role==='admin'&&<RowLink to="/gestao" title="Administração" hint="Acessos, banco oficial e auditoria"/>}
      <Profile onImpact={impact} teacher={teacher}/>
      <RowLink to={'/simulado/'+account.gradeId} title="Simulado da minha faixa" hint="Conteúdo obrigatório · Vale pontos"/>
        {deleting ? <form className="account-form" onSubmit={event => void submit(event, async form => {
          if(!await confirmAction('Seus dados e todas as turmas sob sua responsabilidade serão apagados agora, sem recuperação. As notas dos outros alunos serão preservadas.',owned?.length?'Excluir conta e turmas?':'Excluir conta?','Excluir definitivamente'))return;
          await api('/me', session.token, 'DELETE', {owned:owned?.map(r=>r.id),currentPassword: form.get('currentPassword')});
          session.signOut();
          setDeleting(false);
          setMessage('Conta excluída.');
        })}>
          <h2>Excluir conta</h2>
          <p>Seu perfil, histórico e turmas sob sua responsabilidade serão apagados permanentemente, inclusive as arquivadas. Convites pendentes não preservam a turma. As notas dos demais alunos serão mantidas.</p>{owned?.map(r=><strong key={r.id}>{r.name} {r.archived?"· arquivada":""}</strong>)}
          {currentPassword}
          <div className="actions"><button className="button" disabled={pending}>Confirmar exclusão</button>
            <button className="button secondary" type="button" disabled={pending} onClick={() => setDeleting(false)}>Cancelar</button></div>
        </form> : <button className="button secondary account-delete" type="button" disabled={pending||!owned} onClick={() => setDeleting(true)}>Excluir conta</button>}

      <button className="quiet" type="button" disabled={pending} onClick={()=>void logout()}>Sair</button>
    </FlowPage>
  }
  return <section className={"wrap page account-page"+(!account?" login":"")}>{!account&&<><Link to="/">‹　Voltar</Link><LoginArt/></>}
    <div className="page-intro">{!account&&<small>JUDOQUIZ　 /　 ACESSO</small>}<h1 tabIndex={-1}>{account ? 'Minha conta' : registering ? 'Criar conta' : 'Entrar'}</h1>{!account&&<p>Acesse seus treinos e atividades.</p>}</div>
    {session.checking ? <p role="status">Carregando conta…</p> : session.error ? <>
      <p role="alert">{session.error}</p>
      <div className="actions"><button className="button" onClick={session.retry}>Tentar novamente</button>
        <button className="button secondary" onClick={() => void logout()} disabled={pending}>Sair</button></div>
      {errorNotice}
    </> : <>
      {errorNotice}
      {message && <p className="correct-ink" role="status">{message}</p>}
      <form className="account-form" key={String(registering)} onSubmit={event => void submit(event, async form => {
        const credentials = {username: form.get('username'), password: form.get('password')};
        if (registering) {
          await api('/accounts', null, 'POST', {...credentials, email: form.get('email')});
          chooseTeacher(form.get('role')==='teacher');
          setRegistering(false);
          setMessage('Conta criada. Entre para começar e confirme seu e-mail em Segurança.');
        } else {
          const result = await api<{token: string; account: Account}>('/sessions', null, 'POST', credentials);
          session.signIn(result.token, result.account);
          const code=params.get('codigo');
          if(code&&/^[a-f0-9]{16}$/.test(code))go('/turmas?codigo='+code,{replace:true});
        }
      })}>
        <IdentityFields showEmail={registering}/>
        <label>Senha<input name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} minLength={12} aria-describedby={registering ? 'password-hint' : undefined} required/></label>
        {registering && <p id="password-hint" className="hint">Use pelo menos 12 caracteres na senha.</p>}
        {registering&&<label>Como vai usar o JudoQuiz?<select name="role"><option value="student">Quero estudar</option><option value="teacher">Quero estudar e solicitar acesso docente</option></select></label>}
        <div className="actions">
          <button className="button" disabled={pending} aria-live="polite">
            {registering ? (pending ? 'Criando conta…' : 'Criar conta') : (pending ? 'Entrando…' : 'Entrar')}
          </button>
          {!registering&&<Link to="/recuperar">Esqueci minha senha</Link>}<button className="button secondary" type="button" disabled={pending} onClick={() => {
            setRegistering(!registering);
            setError('');
            setMessage('');
          }}>{registering ? 'Voltar para entrar' : 'Criar conta'}</button>
        </div>
      </form>
    </>}
  </section>;
}

export function AccountListPage({admin = false}: {admin?: boolean}) {
  const {account, token, checking, error: sessionError, signOut} = useAccount();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [params,setParams]=useSearchParams();
  const from=params.get('de')||'', until=params.get('ate')||'';
  const mode=params.get('modo'), grade=params.get('faixa'), group=params.get('turma');
  const change=(key:string,value:string)=>{
    const next=new URLSearchParams(params);
    if(value)next.set(key,value);
    else next.delete(key);
    setParams(next,{replace:true});
  };
  const modality=(a:GradedResult)=>a.config.activity?'Atividade de turma':a.config.official?'Simulado oficial':a.config.mode==='treino'?'Treino livre':'Estudo sem pontos';
  const [attempts, setAttempts] = useState<GradedResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const allowed = Boolean(account && (!admin || account.role === 'admin'));
  useEffect(() => {
    if (!allowed || !token) return;
    let active = true;
    setLoading(true);
    setError('');
    const load = admin
      ? (async()=>{
          const rows:Account[]=[];
          for(let offset=0;active;offset+=directoryPageSize){
            const page=await api<Account[]>('/admin/accounts'+(offset?'?offset='+offset:''),token);
            rows.push(...page);
            if(page.length<directoryPageSize)break;
          }
          if(active)setAccounts(rows);
        })()
      : api<GradedResult[]>('/attempts', token).then(rows => { if (active) setAttempts(rows); });
    load.catch((err: ApiError) => {
      if (!active) return;
      if (err.status === 401) signOut();
      else setError(err.message);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [admin, allowed, token, retry]);

  if (!accountsEnabled) return <Navigate to="/" replace/>;
  const start=from&&new Date(from+'T00:00:00');
  const end=until&&new Date(until+'T23:59:59.999');
  const filtered=attempts.filter(a=>{
    const date=new Date(a.date);
    return (!start||date>=start)&&(!end||date<=end)
      &&(!grade||grade===a.config.gradeId)&&(!mode||mode===modality(a))&&(!group||group===a.config.classId);
  });
  if (!checking && !sessionError && !account) return <Navigate to="/conta" replace/>;
  if(!admin&&!loading&&!error&&!attempts.length)return <FlowPage section="ALUNO　 /　 SUPORTE" title="Meu histórico" subtitle="Simulados e treinos"
    aside={<><h2>Estudo particular</h2><p>Apenas você acompanha os resultados do estudo individual.</p></>}>
    <div className="result-band"><strong>Nenhuma tentativa</strong>A primeira rodada concluída aparecerá aqui.</div>
    <Link className="button" to="/faixas">Escolher faixa</Link>
  </FlowPage>
  if(!admin && params.has('filtrar') && !error) {
    const applied=new URLSearchParams(params);
    applied.delete('filtrar');
    const groups=new Map(attempts.flatMap(({config})=>config.classId&&config.group?[[config.classId,config.group] as const]:[]));
    return <FlowPage title="Filtrar histórico" section="ALUNO　 /　 PERFIL E HISTÓRICO"
      subtitle="Combine os filtros para localizar uma tentativa." back={'/historico?'+applied}
      aside={<><h2>Privacidade</h2><p>Treinos e simulados individuais são privados.</p></>}>
      {loading?<p role="status">Carregando tentativas…</p>:
        <form className="history-filter" onSubmit={e=>{e.preventDefault();setParams(applied,{replace:true})}}>
          <label>De<input type="date" max={until} value={from} onChange={e=>change('de',e.target.value)}/></label>
          <label>Até<input type="date" min={from} value={until} onChange={e=>change('ate',e.target.value)}/></label>
          <label>Faixa<select value={grade||''} onChange={e=>change('faixa',e.target.value)}><option value="">Todas</option>
            {virtualGrades.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <label>Modalidade<select value={mode||''} onChange={e=>change('modo',e.target.value)}><option value="">Todas</option>
            {[...new Set(attempts.map(modality))].map(v=><option key={v}>{v}</option>)}</select></label>
          <label>Turma<select value={group||''} onChange={e=>change('turma',e.target.value)}><option value="">Todas</option>
            {[...groups].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
          <button className="button">Ver tentativas ({filtered.length})</button>
          <button type="button" className="clear-filter" onClick={()=>setParams({filtrar:'1'},{replace:true})}>Limpar filtros</button>
        </form>}
    </FlowPage>
  }
  return <section className="wrap page account-page">
    <div className="page-intro"><h1 tabIndex={-1}>{admin ? 'Administração' : 'Meu histórico'}</h1></div>
    {!admin&&<div className="portal">
      <Link className="row-link" to={'/historico?'+new URLSearchParams([...params,['filtrar','1']])}>Filtrar histórico</Link>
      {params.size>0&&<Link to="/historico">Limpar filtros</Link>}
      <p className="hint">Treinos e simulados individuais são privados.</p>
    </div>}
    {checking ? <p role="status">Carregando conta…</p> : sessionError ? <p role="alert">{sessionError}</p> :
      !allowed ? <p role="alert">Acesso restrito a administradores.</p> : error ? <>
        <p className="wrong-ink" role="alert">{error}</p>
        <button className="button" onClick={() => setRetry(value => value + 1)}>Tentar novamente</button>
      </> : loading ? <p role="status">Carregando {admin ? 'contas' : 'simulados'}…</p> :
      admin ? <div className="account-table" tabIndex={0} role="region" aria-label="Contas cadastradas">
        <table><thead><tr>{['Usuário', 'E-mail', 'Papel'].map(label =>
          <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{accounts.map(row => <tr key={row.id}>
            <th scope="row">{row.username}</th><td>{row.email}</td><td>{row.role}</td>

          </tr>)}</tbody></table>
      </div> : filtered.length ? <ul className="account-history">{filtered.map(attempt => <li key={attempt.id}>
        <Link to={'/resultado/' + attempt.id}>{attempt.config.activity||modality(attempt)} · {attempt.config.group} {beltName(attempt.config.gradeId)} · {new Date(attempt.date).toLocaleString('pt-BR')}</Link>
        <span>{Math.round(100*attempt.correct/(attempt.correct+attempt.wrong))}% · {attempt.correct} {attempt.correct===1?'acerto':'acertos'} · {attempt.wrong} {attempt.wrong===1?'erro':'erros'} {attempt.seconds!==undefined&&`· ${attempt.seconds} s`} · {attempt.scoreDelta > 0 ? '+' : ''}{attempt.scoreDelta} {Math.abs(attempt.scoreDelta)===1?'ponto':'pontos'}</span>
      </li>)}</ul> : <p>{attempts.length?'Nenhuma tentativa com esses filtros.':'Conclua um simulado com a sua conta para vê-lo aqui.'}</p>}
    <Link className="text-link account-back" to="/conta">Voltar à conta</Link>
  </section>;
}
