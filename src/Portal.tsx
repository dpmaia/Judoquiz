import {FlowPage,RowLink} from './FlowPage';
import {OfficialBank,MediaLibrary} from './OfficialBank';
import {confirmAction} from './confirmation';
import {useEffect,useId,useState,type FormEvent,type ReactNode} from 'react';
import {preparePhoto} from './photo';
import {Link,Navigate,useNavigate,useParams,useLocation} from 'react-router-dom';
import {accountsEnabled,api,useAccount} from './accountApi';
import {grades,questions} from './content';
import {type Attempt} from './domain';
import {progression,virtualGrades} from './progression';

type Row=Record<string,any>;
type Send=(action:string,body?:Row,warning?:string)=>Promise<any>;
const date=(s:string)=>new Date(s).toLocaleString('pt-BR');
const fields=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();return Object.fromEntries(new FormData(e.currentTarget))};
const art=<img className="painting" src={import.meta.env.BASE_URL+'dojo/968e3b44fb8b89e4.png'} alt="Dois judocas em uma projeção"/>;
export function Landing(){
  const {account}=useAccount();
  if(account)return <StudentHome/>;
  return <section className="wrap page portal"><div className="columns welcome"><div>
    <small>JUDOQUIZ　 /　 ESTUDO DE JUDÔ</small><h1 tabIndex={-1}>Prepare-se para a próxima faixa</h1>
    <p>Estude teoria e reconheça técnicas de judô em questões com imagens e vídeos.</p>
    <div className="actions">
      {accountsEnabled ? <>
        <Link className="button" to="/conta?criar=1">Criar conta</Link>
        <Link className="button secondary" to="/conta">Entrar</Link>
      </> : <>
        <Link className="button" to="/faixas">Escolher faixa</Link>
        <Link className="button secondary" to="/treino">Treino livre</Link>
      </>}
      <Link to="/como-funciona">Como funciona</Link>
    </div>
  </div>{art}</div>
  <div className="columns">
    <div><h2>Comece por aqui</h2>
      {accountsEnabled ? <Link to="/treino">Treino livre →</Link> : <Link to="/requisitos">Requisitos por faixa →</Link>}
    </div>
    <div><h2>{grades.length} faixas{!accountsEnabled&&' · '+questions.length+' questões'}</h2>
      <p>Estude com questões do programa da FMJ. A graduação presencial depende do seu professor.</p>
    </div>
  </div></section>
}
export function About(){
  return <FlowPage guest back="/" section="JUDOQUIZ　 /　 ESTUDO DE JUDÔ" title="Como funciona"
    aside={accountsEnabled
      ? <><h2>Graduação presencial</h2><p>A faixa virtual mostra seu desempenho no JudoQuiz. A graduação no dojô depende do seu professor.</p></>
      : <><h2>Estudo como visitante</h2><p>Ao terminar a rodada, você pode revisar as respostas. Os resultados ficam salvos apenas neste navegador.</p></>}>
    <RowLink title="Treino livre" hint="Escolha os temas e veja a correção após cada resposta." to="/treino"/>
    {accountsEnabled ? <>
      <RowLink title="Simulado oficial" hint="Na sua faixa virtual, acertos somam 10 e erros descontam 15 pontos." to="/faixas"/>
      <RowLink title="Atividades de turma" hint="Entre na sua conta para responder às atividades do professor." to="/turmas"/>
    </> : <RowLink title="Simulado por faixa" hint="Escolha uma faixa e pratique com questões do programa da FMJ." to="/faixas"/>}
    <RowLink title="Requisitos por faixa" hint="Confira o programa da FMJ." to="/requisitos"/>
  </FlowPage>
}
function StudentHome(){
  const {account}=useAccount();
  const {data,status}=usePanel('/profile');
  if(!account)return null;
  const grade=virtualGrades.find(g=>g.id===account.gradeId);
  const next=progression.thresholds.find(v=>v.minimum>account.score);
  return <FlowPage title="Bem-vindo ao dojô" section="ALUNO　 /　 PERFIL E HISTÓRICO"
    subtitle="Escolha seu próximo estudo." aside={<>
      <h2>Faixa virtual</h2><p>{next?'A próxima meta é chegar a '+next.minimum.toLocaleString('pt-BR')+' pontos.':'Você chegou à faixa marrom.'}</p>
      <Link to="/faixa-virtual">Faixas e pontos →</Link></>}>
    {status}
    <div className="standing"><strong>{grade?.name}</strong><b>{account.score.toLocaleString('pt-BR')} pontos</b></div>
    <OpenRounds/>
    <RowLink title="Simulado da minha faixa" hint="Vale pontos" to={'/simulado/'+account.gradeId}/>
    <RowLink title="Tenho um convite" hint="Entrar em uma turma" to="/turmas"/>
    <RowLink title="Treino livre" hint="Estudar por tema" to="/treino"/>
    {data?.status==='approved'&&<RowLink title="Área do professor" hint="Turmas, simulados e entregas" to="/professor"/>}
    {account.role==='admin'&&<RowLink title="Administração" to="/gestao"/>}
  </FlowPage>
}
export function LoginArt(){return <aside>{art}<h2>Seu estudo continua aqui</h2><p>O histórico pertence ao seu perfil. Apenas entregas de turma ficam disponíveis ao professor.</p></aside>}
function usePanel(path:string){
  const {token}=useAccount();
  const location=useLocation();
  const [data,set]=useState<Row>();
  const [error,fail]=useState('');
  const [notice,notify]=useState('');
  const [busy,wait]=useState(false);
  const [version,reload]=useState(0);
  useEffect(()=>{set(undefined);fail('')},[token,path,location.key]);
  useEffect(()=>{
    if(!path||!token)return;
    let active=true;
    async function load(){
      const data=await api<Row>(path,token);
      // Large directories use bounded server pages; retain the existing client filters.
      let offset=0;
      while(active&&typeof data.nextOffset==='number'&&data.nextOffset>offset){
        offset=data.nextOffset;
        const next=await api<Row>(path+'?offset='+offset,token);
        for(const key of ['classes','users','reports'])if(Array.isArray(next[key]))data[key]=[...(data[key]??[]),...next[key]];
        data.nextOffset=next.nextOffset;
      }
      if(active)set(data);
    }
    load().catch(e=>{if(active)fail(e.message)});
    return ()=>{active=false};
  },[token,path,version,location.key]);
  const send:Send=async(url,body={},warning)=>{
    if(busy||warning&&!await confirmAction(warning))return;
    fail('');notify('');wait(true);
    try{
      const r=await api(url,token,'POST',body);
      if(!url.endsWith('/bank')){
        notify('Dados atualizados.');
        reload(v=>v+1);
      }
      return r??true;
    }catch(e){fail((e as Error).message)}finally{wait(false)}
  };
  const status=<>{error?<p role="alert">{error} <button onClick={()=>{fail('');reload(v=>v+1)}}>Tentar novamente</button></p>:<span role="status">{busy?'Salvando…':path&&!data?'Carregando…':notice}</span>}</>;
  return {data,send,status};
}
export function Denied(){
  return <FlowPage title="Acesso negado" section="ALUNO　 /　 SUPORTE" back="/conta"
    subtitle="Sua conta não tem permissão para consultar esta área."
    aside={<><h2>Privacidade</h2><p>O acesso depende do seu papel e das permissões concedidas em cada turma.</p></>}>
    <div className="result-band"><strong>Conteúdo restrito</strong>Somente pessoas autorizadas podem consultar estes dados.</div>
    <Link className="button" to="/turmas">Voltar às turmas</Link>
    <RowLink to="/conta" title="Conferir meus papéis"/>
  </FlowPage>
}
export function NewPasswordFields({confirmLabel}:{confirmLabel:string}){
  return <>
    <label>Nova senha<input name="password" type="password" autoComplete="new-password" minLength={12} required/></label>
    <label>{confirmLabel}<input name="confirm" type="password" autoComplete="new-password" minLength={12} required/></label>
  </>;
}

export function Access(){
  const [reset,toggle]=useState(false);
  const {send,status}=usePanel('');
  const [message,setMessage]=useState('');
  const [mismatch,check]=useState(false);
  return <FlowPage guest section="JUDOQUIZ　 /　 ACESSO" title={reset?'Redefinir senha':'Recuperar acesso'}
    subtitle={reset?'Use o código recebido para escolher outra senha.':'Informe o e-mail usado no cadastro.'}
    aside={<><h2>Confira a caixa de entrada</h2><p>Se houver uma conta com esse e-mail, enviaremos um código de uso único válido por 30 minutos.</p></>}>
    {status}{message&&<p role="status">{message}</p>}{mismatch&&<p role="alert">As senhas não coincidem.</p>}
    <form key={String(reset)} onSubmit={async e=>{
      const {confirm,...body}=fields(e);
      if(reset&&confirm!==body.password){check(true);return}
      check(false);
      if(await send(reset?'/reset':'/recover',body)){
        setMessage(reset?'Senha atualizada. Entre com a nova senha.':'Se houver uma conta disponível, confira seu e-mail e a pasta de spam. Se o código não chegar, tente novamente.');
        toggle(!reset);
      }
    }}>
    {reset?<><label>Código recebido<input name="code" autoComplete="one-time-code" required/></label>
      <NewPasswordFields confirmLabel="Confirmar senha"/></>:<label>E-mail<input name="email" autoComplete="email" type="email" required/></label>}
    <button>{reset?'Salvar senha':'Enviar código'}</button></form><button onClick={()=>{check(false);setMessage('');toggle(!reset)}}>{reset?'Voltar':'Já tenho o código'}</button>
    <Link className="flow-back" to="/conta">Entrar</Link></FlowPage>
}
export function NoteForm({action,label,submit}:{action:string;label:string;submit:(value:string)=>Promise<unknown>}){
  const [sent,setSent]=useState(false);
  const [saving,setSaving]=useState(false);
  return <details>
    <summary>{action}</summary>
    <form onSubmit={async event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const value=String(new FormData(form).get('note')).trim();
      if(!value||saving)return;
      setSaving(true);
      try {
        if(await submit(value)){
          form.reset();
          setSent(true);
        }
      }finally{setSaving(false)}
    }}>
      <label>{label}<textarea name="note" required maxLength={1000} onChange={()=>setSent(false)}/></label>
      <button disabled={saving}>{saving?'Enviando…':'Enviar'}</button>
      {sent&&<p role="status">{action==='Reportar erro'?'Relato enviado.':'Comentário enviado.'}</p>}
    </form>
  </details>
}
export function Marks({id,question}:{id:string;question:string}){
  const {send,status}=usePanel('');
  return <div className="portal"><button onClick={()=>send('/marks',{id,question,favorite:true})}>Favoritar</button>
    <NoteForm action="Reportar erro" label="Descreva o erro nesta questão" submit={report=>send('/marks',{id,question,report})}/>{status}</div>
}
function Levels(){
  const {account}=useAccount();
  return <table className="levels"><thead><tr><th>Faixa</th><th>Entrada</th><th>Proteção</th></tr></thead>
    <tbody>{progression.thresholds.map((v,i)=><tr key={v.gradeId} aria-current={v.gradeId===account?.gradeId}>
      <td>{virtualGrades[i].name}</td><td>{v.minimum.toLocaleString('pt-BR')}</td><td>{v.keep?v.keep.toLocaleString('pt-BR'):'—'}</td>
    </tr>)}</tbody>
  </table>
}
export function MyLevel(){
  const {data,status}=usePanel('/attempts');
  const {account}=useAccount();
  const index=virtualGrades.findIndex(g=>g.id===account?.gradeId);
  const current=progression.thresholds[index];
  const next=progression.thresholds[index+1];
  const last=Array.isArray(data)?data.find(a=>a.config.official):undefined;
  return <FlowPage title="Faixa virtual" section="ALUNO　 /　 PERFIL E HISTÓRICO" back="/conta"
    subtitle="Sua graduação no dojô permanece independente."
    aside={<><h2>Como pontuar</h2><p>No simulado oficial da faixa atual, cada acerto soma 10 e cada erro desconta 15 pontos. O saldo nunca fica negativo.</p></>}>
    {status}
    {account&&current&&<>
      <div className="result-band"><strong>{virtualGrades[index].name}</strong>{account.score.toLocaleString('pt-BR')} pontos</div>
      {next?<><p>Próxima faixa · {virtualGrades[index+1].name} com {next.minimum.toLocaleString('pt-BR')} pontos</p>
        <progress className="grade-progress" aria-label="Progresso até a próxima faixa" value={account.score} max={next.minimum}/>
      </>:<p>Você chegou à última faixa virtual deste programa.</p>}
      {last&&<RowLink title="Último simulado" hint={last.correct+' acertos · '+last.wrong+' erros · '+(last.scoreDelta>0?'+':'')+last.scoreDelta+' pontos'} to={'/resultado/'+last.id}/>}
      <Link className="button" to={'/simulado/'+account.gradeId}>Simulado da minha faixa</Link>
      <RowLink title="Limites e proteção" hint={'A faixa atual é mantida a partir de '+current.keep.toLocaleString('pt-BR')+' pontos.'} to="/faixa-virtual"/>
      <details><summary>Ver exemplo de saldo zero</summary><p>Se você tem 10 pontos e erra uma questão, perde só os 10 pontos disponíveis.</p></details>
    </>}
  </FlowPage>
}
export function LevelPage(){
  return <FlowPage title="Faixas e pontos" section="ALUNO　 /　 DECISÕES DA V1"
    subtitle="O saldo inicial é zero. A faixa virtual muda automaticamente."
    aside={<><h2>Faixa virtual e graduação real</h2><p>A proteção não dá pontos extras. Depois de uma queda, é preciso atingir novamente o valor de entrada para subir. Seu exame no dojô é independente.</p><Link to="/requisitos">Requisitos por faixa →</Link></>}>
    <p className="hint">Para subir, atinja o valor de entrada. A queda só ocorre abaixo do limite de proteção.</p>
    <h2>Limites por faixa</h2><p className="hint">A margem equivale a 20% da distância até a faixa anterior.</p>
    <Levels/>
    <details className="example"><summary>Ver exemplo de proteção</summary><p>Quem chegou à amarela mantém a faixa com 1.280 pontos. Com 1.279 volta à azul/amarela.</p></details>
    <Link className="button secondary" to="/conta">Voltar à minha faixa</Link>
  </FlowPage>
}
function OpenRounds(){
  const {token}=useAccount();
  const [attempts,set]=useState<Attempt[]>([]);
  const [error,fail]=useState('');
  const go=useNavigate();
  useEffect(()=>{
    let active=true;
    api<Attempt[]>('/attempts/open',token).then(rows=>{if(active)set(rows)}).catch(e=>{if(active)fail(e.message)});
    return ()=>{active=false}
  },[token]);
  if(error)return <p role="alert">{error}</p>;
  return <>{attempts.map(a=>{
    const done=Object.keys(a.answers??{}).length;
    return <section key={a.id} className="resume"><h2>Rodada interrompida</h2>
      <div className="result-band"><strong>{done} de {a.questions.length}</strong>Respostas salvas</div>
      {a.deadline&&<p className="info-block"><b>Retome até {date(a.deadline)}</b><br/>{a.config?.activity?'O prazo da atividade continua correndo.':'A pausa não reinicia o prazo. Questões em branco contam como erros.'}</p>}
      <button className="button" onClick={()=>go('/quiz/'+a.id)}>Retomar {a.config?.activity||a.config?.mode}</button>
    </section>
  })}</>
}
function Photo({value,name,processing,onProcessing}:{value:string;name:string;processing:boolean;onProcessing:(value:boolean)=>void}){
  const [src,set]=useState(value);
  const [error,fail]=useState('');
  const hint=useId();
  return <div className="photo-field">
    <label>Foto{src&&<img width="88" alt="Prévia da foto" src={src}/>}
      <input type="file" accept="image/*" aria-describedby={hint} disabled={processing} onChange={async e=>{
        const input=e.currentTarget;
        const file=input.files?.[0];
        // Allow the same photo to be chosen again after removal or an error.
        input.value='';
        if(!file)return;
        fail('');
        onProcessing(true);
        try{set(await preparePhoto(file))}
        catch{fail('Não foi possível abrir esta foto. Escolha outra imagem, de preferência JPG ou PNG.')}
        finally{onProcessing(false)}
      }}/>
    </label>
    <p id={hint} className="hint">Escolha uma foto da galeria. Ela será ajustada automaticamente.</p>
    {processing&&<p role="status">Preparando foto…</p>}
    {error&&<p role="alert">{error}</p>}
    <input type="hidden" name={name} value={src}/>
    {src&&<button type="button" disabled={processing} onClick={()=>{set('');fail('')}}>Remover imagem</button>}
  </div>
}
export function StudyProfile(){
  const {data,send,status}=usePanel('/profile');
  const {account,setPhoto}=useAccount();
  const [processing,onProcessing]=useState(false);
  return <>{status}{data&&<form onSubmit={async e=>{
    const body=fields(e);
    if(processing)return;
    const saved=await send('/profile',body);
    if(saved&&account&&typeof body.photo==='string')setPhoto(account.id,body.photo);
  }}>
    <label>Graduação presencial declarada<input name="physical" defaultValue={data.physical}/></label>
    <Photo name="photo" value={data.photo} {...{processing,onProcessing}}/>
    <button disabled={processing}>Salvar perfil de estudo</button>
  </form>}</>
}
export function Profile({onImpact,teacher}:{teacher:boolean;onImpact:(rows:Row[])=>void}){
  const {data,send,status}=usePanel('/profile');
  useEffect(()=>{if(data)onImpact(data.owned)},[data,onImpact]);
  return <div className="portal">{status}
    <OpenRounds/>
    <RowLink title="Faixa virtual" to="/minha-faixa" hint="Seu último simulado e a próxima meta"/>
    <RowLink title="Faixas e pontos" to="/faixa-virtual" hint="Consulte os limites da sua faixa"/>
    {data&&<>
      {data.status==='approved'&&<RowLink title="Área do professor" to="/professor" hint="Gerencie turmas e atividades"/>}
      <details open={teacher||undefined}><summary>Papéis e acessos</summary><p>Aluno · {data.status==='approved'?'Professor autorizado':data.status==='pending'?'Solicitação enviada':data.status==='denied'?'Pedido recusado':'Acesso individual'}</p>
        {(!data.status||data.status==='denied')&&<form onSubmit={e=>send('/teacher',fields(e))}>
          {Object.entries({name:'Nome completo',academy:'Academia',grade:'Graduação',reason:'Justificativa'}).map(([k,l])=><label key={k}>{l}<input name={k} required/></label>)}
          <button>Solicitar acesso docente</button></form>}
      </details>
      <details><summary>Questões favoritas</summary>{!data.marks.length&&<p>Nenhuma questão favorita.</p>}{data.marks.map((m:Row)=><p key={m.attempt_id+m.question_id}><Link to={'/resultado/'+m.attempt_id+'?revisao=todas'}>{m.prompt} · v{m.version}</Link><button onClick={()=>send('/marks',{id:m.attempt_id,question:m.question_id,favorite:false})}>Remover</button></p>)}</details>
    </>}</div>
}
export function Management(){
  const {account,checking,logout}=useAccount();
  const {data,send,status}=usePanel(account?.role==='admin'?'/manage':'');
  const {input,search}=useSearch('Buscar questão');
  const {area}=useParams();
  const go=useNavigate();
  if(checking)return <p role="status">Verificando acesso…</p>;
  if(account?.role!=='admin')return <Denied/>;
  const titles:Record<string,string>={usuarios:'Usuários',pedidos:'Validar professores',banco:'Banco oficial',programa:'Programa de graduação',pontos:'Pontuação virtual',registro:'Registro de ações'};
  const title=area==='midias'?'Mídia e referência':area?titles[area]:'Administração';
  if(!title)return <Navigate to="/gestao" replace/>;
  const panel=(children:ReactNode,subtitle:string,heading:string,info:string)=><FlowPage title={title}
    section="ADMINISTRAÇÃO　 /　 PLATAFORMA" back={area==='pontos'?'/gestao/programa':area?'/gestao':''}
    subtitle={subtitle} aside={<><h2>{heading}</h2><p>{info}</p>{area&&<Link to="/gestao">Voltar ao painel →</Link>}</>}>
    {status}{children}
  </FlowPage>;
  if(!data)return panel(null,'Acesso restrito · JudoQuiz','Acesso explícito','Somente administradores autorizados acessam este painel.');
  const users:Row[]=data.users;
  const suspended=users.filter(u=>u.suspended).length;
  const pending=users.filter(u=>u.status==='pending').length;
  if(!area)return panel(<>
    <div className="result-band"><strong>{users.length} contas</strong>{users.length-suspended} ativas · {suspended} suspensas</div>
    <RowLink to="/gestao/usuarios" title="Gerenciar usuários" hint="Buscar, suspender e editar acessos"/>
    <RowLink to="/gestao/pedidos" title="Validar professores" hint={pending===1?'1 pedido em análise':pending+' pedidos em análise'}/>
    <RowLink to="/gestao/banco" title="Banco oficial" hint="Questões, mídias e referências"/>
    <RowLink to="/gestao/programa" title="Programa de graduação" hint="FMJ e faixas virtuais"/>
    <RowLink to="/gestao/registro" title="Registro de ações" hint="Últimas alterações administrativas"/>
    <button className="quiet" onClick={async()=>{
      await logout();go('/conta',{replace:true});
    }}>Encerrar sessão</button>
  </>,'Acesso restrito · JudoQuiz','Acesso explícito','Somente administradores autorizados acessam este painel. '+data.metrics.classes+' turmas e '+data.metrics.attempts+' tentativas concluídas.');
  if(area==='programa')return panel(<>
    <div className="result-band"><strong>FMJ</strong>Art. 8º · Programa V1</div>
    <RowLink to="/requisitos" title="Requisitos e referências" hint="Graduações da FMJ"/>
    <RowLink to="/gestao/pontos" title="Progressão virtual" hint="Limites e modalidades"/>
    <RowLink to="/gestao/banco" title="Banco oficial" hint="Questões do programa"/>
  </>,'Federação Mineira de Judô · Programa em uso','Histórico','Cada nova tentativa guarda o programa e a versão usados.');
  if(area==='pontos')return panel(<>
    <p className="info-block">A fórmula e os limites só podem ser alterados no código.</p>
    <h2>Simulado oficial da faixa atual</h2>
    <p>Acerto +10 · Erro −15 · Saldo mínimo de 0</p><p>Sorteio do conteúdo obrigatório, sem filtros ou questões complementares.</p>
    <h2>Limites e proteção</h2><Levels/>
    <p>A promoção ocorre no valor de entrada. A faixa só cai abaixo do limite protegido de 20% do intervalo anterior.</p>
    <Link to="/gestao/programa">Voltar ao programa</Link>
  </>,'Regras da V1 · Somente consulta','Prazo e elegibilidade','Após uma interrupção, a retomada fica disponível por 24 horas. No vencimento, as questões em branco contam como erros.');
  if(area==='midias')return panel(<MediaLibrary data={data} send={send}/>,'Banco oficial · Conferência editorial','Direitos de uso','Registre autoria, licença e atribuição antes de disponibilizar a mídia. Alterações ficam associadas à versão da questão.');
  if(area==='banco')return panel(<>
    {input}
    <OfficialBank data={data} search={search.toLowerCase()} send={send}/>
  </>,'Programa FMJ · Conteúdo publicado e em revisão','Preservação de versões','Cada entrega mantém a questão apresentada ao aluno. Confira autoria, licença e referência antes de publicar uma nova versão.');
  if(area==='registro')return panel(
    <AuditLog events={data.events}/>,
    'Atividade administrativa recente','Visibilidade',
    'A lista mostra as 100 ações mais recentes e as contas envolvidas quando disponíveis.'
  );
  const requests=area==='pedidos';
  return panel(
    <UserDirectory users={users} requests={requests} accountId={account.id} send={send}/>,
    requests?'Solicitações de acesso docente':'Pesquise pelo nome, usuário ou e-mail.',
    requests?'Análise manual':'Operações disponíveis',
    requests?'A aprovação vale para as turmas em que o docente for autorizado. O acesso administrativo é independente.':'Abra um cadastro para consultar os papéis da conta ou revisar o acesso.'
  );
}

function useSearch(label:string){
  const [search,set]=useState('');
  const term=search.toLocaleLowerCase('pt-BR').trim();
  const find=(text:string)=>text.toLocaleLowerCase('pt-BR').includes(term);
  const input=<label>{label}<input type="search" value={search} onChange={e=>set(e.target.value)}/></label>;
  return {input,search,find};
}

const labels:Record<string,string>={
  approved:'Acesso docente aprovado',
  denied:'Acesso docente recusado ou revogado',
  suspend:'Suspensão',
  restore:'Reativação',
  draft:'Rascunho salvo',
  publish:'Publicação',
  close:'Encerramento',
  create:'Criação',
  rights:'Permissões alteradas',
  archive:'Arquivamento',
  delete:'Exclusão',
  transfer:'Transferência',
  invite:'Convite',
  approve:'Matrícula aprovada',
  remove:'Remoção',
  edit:'Edição',
  leave:'Saída',
  revoke:'Revogação',
  assistant:'Convite de auxiliar',
  accept:'Convite aceito',
  reject:'Convite recusado',
  deny:'Matrícula recusada',
  renew:'Código renovado',
  duplicate:'Duplicação',
  feedback:'Comentário',
  file:'Atividade arquivada'
};

function AuditLog({events}:{events:Row[]}){
  const [operation,filterOperation]=useState('');
  const {input,find}=useSearch('Buscar por usuário');
  const shown=events.filter(r=>(!operation||operation===r.action)&&find([r.username,r.affected].join(' ')));
  return <>
    <label>Operação<select value={operation} onChange={e=>filterOperation(e.target.value)}><option value="">Todas as operações</option>
      {[...new Set(events.map(r=>r.action))].map(v=><option key={v} value={v}>{labels[v]||v}</option>)}</select></label>
    {input}
    {!shown.length&&<p>Nenhum registro encontrado.</p>}
    {shown.map(r=><article className="delivery" key={r.id}><strong>{labels[r.action]||r.action}</strong><p>{r.username||'Conta excluída'} {r.affected&&'→ '+r.affected} · {date(r.at)}</p>{r.reason&&<p>{r.reason}</p>}</article>)}
  </>;
}

function UserDirectory({users,requests,accountId,send}:{users:Row[];requests:boolean;accountId:string;send:Send}){
  const [role,filterRole]=useState('');
  const [state,filterState]=useState('');
  const {input,find}=useSearch('Buscar usuário');
  const shown=users.filter(u=>(!requests||u.status==='pending')&&find([u.username,u.details?.name,u.email].join(' '))
    &&(!role||role==='admin'&&u.role==='admin'||role==='teacher'&&u.status==='approved'||role==='student'&&u.role==='user'&&u.status!=='approved')
    &&(!state||u.suspended===(state==='suspended')));
  return <>
    {input}
    {!requests&&<div className="filters">
      <label>Papel<select value={role} onChange={e=>filterRole(e.target.value)}><option value="">Todos os papéis</option><option value="admin">Administrador</option><option value="teacher">Professor</option><option value="student">Somente aluno</option></select></label>
      <label>Situação<select value={state} onChange={e=>filterState(e.target.value)}><option value="">Todas as contas</option><option value="active">Ativas</option><option value="suspended">Suspensas</option></select></label>
    </div>}
    {!shown.length&&<p>{requests?'Nenhuma solicitação pendente.':'Nenhuma conta encontrada.'}</p>}
    {shown.map(u=>{
        const act=(label:string,action:string)=><button onClick={()=>send('/manage',{action,id:u.id},label+' '+u.username+'?')}>{label}</button>;
        return <details key={u.id}><summary>{u.username} {u.status==='pending'?'· Solicitação pendente':''}</summary>
          <p>{u.role==='admin'?'Administrador · ':''}{u.suspended?'Suspenso':'Aluno'} {u.status==='approved'?'· Professor':''}</p>
          {u.details&&<><h3>{u.details.name} · {u.details.academy}</h3>
            <p>Graduação declarada · {u.details.grade}</p><p>Justificativa · {u.details.reason}</p></>}
          {u.id!==accountId&&!u.suspended&&<details><summary>Papéis e permissões</summary>
            <p className="info-block">O acesso administrativo é independente do papel docente. A alteração encerra as sessões desta conta.</p>
            <form onSubmit={event=>{
              const f=fields(event);
              void send('/manage',{action:'admin',id:u.id,data:{enabled:u.role!=='admin',reason:f.reason}},'Confirmar a alteração de acesso administrativo de '+u.username+'?')
            }}>
              <label>Justificativa<input name="reason" maxLength={500} required/></label>
              <button>{u.role==='admin'?'Revogar administração':'Conceder administração'}</button>
            </form></details>}
          {u.id!==accountId&&<>{u.status==='pending'&&<>{act('Aprovar','approved')}{act('Recusar','denied')}</>}
          {u.status==='approved'&&act('Revogar acesso docente','denied')}
          {u.role!=='admin'&&(u.suspended?act('Reativar','restore'):act('Suspender','suspend'))}</>}</details>
    })}
  </>;
}

export {usePanel,Photo,fields,date};
export type {Row,Send};
