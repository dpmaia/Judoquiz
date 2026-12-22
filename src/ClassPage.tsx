import {useState} from 'react';
import {Link,Navigate,useNavigate,useSearchParams} from 'react-router-dom';
import {useAccount} from './accountApi';
import {usePanel,Photo,fields,date,NoteForm,type Row,type Send} from './Portal';
import {FlowPage} from './FlowPage';
import {grades} from './content';
import {categoryNames,type Question} from './domain';
import {shuffle} from './quiz';
import {considered,gradeLabels as grade} from './report';
function GroupForm({group,save}:{group?:Row;save:(v:Row)=>void}){
  const [processing,onProcessing]=useState(false);
  return <form onSubmit={e=>{const body=fields(e);if(!processing)save(body)}}><label>Nome da turma<input name="name" defaultValue={group?.name} required/></label>
    <label>Descrição<textarea name="description" defaultValue={group?.description}/></label>
    <label>Faixas contempladas<input name="belts" defaultValue={group?.belts}/></label>
    <Photo name="image" value={group?.image||''} {...{processing,onProcessing}}/><button disabled={processing}>{group?'Salvar turma':'Criar turma'}</button></form>
}
export function ClassPage(){
  const {data,status,send}=usePanel('/classes');
  const [params]=useSearchParams();
  const {account,checking}=useAccount();
  const code=params.get('codigo');
  if(!checking&&!account&&code&&/^[a-f0-9]{16}$/.test(code))return <Navigate to={'/conta?codigo='+code} replace/>;
  return <FlowPage title="Minhas turmas" section={data?.staff?'PROFESSOR　 /　 GESTÃO DE TURMAS':'ALUNO　 /　 TURMAS'} back={data?.staff?'/professor':'/'}
    subtitle="Acompanhe as matrículas e os convites da sua conta." aside={<><h2>Seu papel é local</h2><p>Você pode participar de várias turmas. Sair de uma delas preserva suas tentativas e os demais vínculos.</p><Link to="/requisitos">Requisitos por faixa →</Link></>}>
    {status}
    <details className="example" open={params.has('codigo')||undefined}><summary>Entrar com código</summary>
    <form onSubmit={e=>send('/classes/join',fields(e))}><label>Código da turma<input name="code" defaultValue={params.get('codigo')||''} required/></label><button>Solicitar entrada</button></form></details>
    {data?.staff&&<details open={params.has("nova")||undefined}><summary>Nova turma</summary><GroupForm save={v=>send('/classes',v)}/></details>}
    {data&&!data.classes.length&&<p>Você ainda não participa de nenhuma turma.</p>}
    {data?.classes.map((g:Row)=><Group others={data.classes.filter((o:Row)=>o.id!==g.id&&o.staff&&!o.archived&&(o.mine||o.rights[4]))} key={g.id} g={g} act={(action,b,w)=>send('/classes/'+g.id+'/'+action,b,w)}/>)}
  </FlowPage>
}
function Group({g,act,others}:{g:Row;act:Send;others:Row[]}){
  const [params]=useSearchParams();
  const can=(i:number)=>g.staff&&(g.mine||g.rights?.[i]);
  const link=location.href.split('?')[0]+'?codigo='+g.code;
  const [copied,copy]=useState('');
  const active=g.mine||g.status==='active';
  const button=(label:string,action:string,b?:Row,warning?:string)=><button onClick={()=>act(action,b,warning)}>{label}</button>;
  return <details open={params.get('turma')===g.id||undefined}><summary>
    {g.image&&<img className="class-photo" src={g.image} alt=""/>}
    <span className="class-summary-name">{g.name} · {g.archived?'Arquivada':g.mine?'Responsável':g.transfer?'Transferência pendente':g.status==='invited'?'Convite':g.status==='denied'?'Recusada':!active?'Pedido enviado':g.staff?'Auxiliar':'Aluno'}</span></summary>
    {g.image&&<img width="96" src={g.image} alt=""/>}<p>{[g.description,g.belts].filter(Boolean).join(' · ')} {(g.description||g.belts)&&' · '}Responsável {g.responsible}</p>
    {g.transfer&&<>{button('Assumir turma','decision',{accept:true},'Aceitar a responsabilidade da turma?')}{button('Recusar transferência','decision',{accept:false})}</>}
    {!g.archived&&g.status==='invited'&&<>{button('Aceitar convite','accept')}{button('Recusar convite','reject',{},'Recusar convite?')}</>}
    {active&&<>
    {g.activities?.map((a:Row)=><Activity key={a.id} {...{a,g,act,can}}/>)}
    {g.staff&&<>
      {!g.archived&&can(4)&&<Editor g={g} act={act} others={others}/>}
      {!g.archived&&can(8)&&<details><summary>Editar turma</summary><GroupForm group={g} save={data=>act('edit',{data})}/></details>}
      {!g.archived&&can(1)&&<details><summary>Código e link</summary>{g.code&&<><p>{g.code}</p><Link to={'/turmas?codigo='+g.code}>{link}</Link>
        <button onClick={()=>navigator.clipboard.writeText(link).then(()=>copy('Link copiado'),()=>copy('Copie o endereço acima.'))}>Copiar link</button>{copied}
        {button('Invalidar código','revoke',{},'Invalidar o código e o link?')}</>}{button('Gerar novo código','renew',{},'Substituir o código anterior?')}</details>}
      {['Convidar aluno','Convidar auxiliar','Transferir turma'].map((label,i)=>(i===2?g.mine:!g.archived&&can(i?9:1))&&<details key={label}><summary>{label}</summary>
        <form onSubmit={e=>{const f=fields(e);void act(['invite','assistant','transfer'][i],{user:f.user,stay:!!f.stay},i===2?'A responsabilidade só muda após o aceite. Enviar convite?':undefined)}}>
          <label>Nome de usuário<input name="user" required/></label>{i===2&&<label><input type="checkbox" name="stay"/>Permanecer como auxiliar</label>}<button>Enviar convite</button></form>
          {i===2&&g.recipient&&<p>Transferência pendente.</p>}</details>)}
      {g.people?.map((p:Row)=>{
        const user=p.username;
        return <details key={p.account_id}><summary>{user} · {p.status==='requested'?'Solicitação':p.status==='invited'?'Convite enviado':p.status==='denied'?'Convite recusado':p.kind==='assistant'?'Auxiliar':'Aluno'}</summary>
          {!g.archived&&p.status==='requested'&&can(2)&&<>{button('Aprovar matrícula','approve',{user})}{button('Recusar','deny',{user},'Recusar matrícula?')}</>}
          {!g.archived&&g.mine&&p.kind==='assistant'&&p.status==='active'&&<Link className="row-link" to={'/professor/'+g.id+'/permissoes/'+p.account_id}>Permissões de {user}<span aria-hidden="true"> →</span></Link>}
          {(g.mine||can(3)&&p.kind==='student'&&p.status==='active')&&button('Remover','remove',{user},'Encerrar tentativas abertas e remover este vínculo? O histórico fica preservado.')}
        </details>
      })}
      {g.mine&&<>{g.archived?button('Reativar','restore',{},'Reabrir atividades e matrículas?'):button('Arquivar','archive',{},'Bloquear novas atividades e matrículas sem perder o histórico?')}
        {button('Excluir turma','delete',{},'Excluir turma, convites e vínculos definitivamente? As entregas dos alunos serão preservadas.')}</>}
    </>}
    {!g.mine&&button('Sair da turma','leave',{},'Encerrar atividades abertas e sair? Seu histórico será mantido.')}
    </>}
  </details>
}
const review:Record<string,string>={now:'Após a entrega',close:'Após o encerramento',never:'Sem revisão'};
function Activity({a,g,act,can}:{a:Row;g:Row;act:Send;can:(i:number)=>boolean}){
  const [params]=useSearchParams();
  const go=useNavigate(),r=a.rules,results:Row[]=a.results||[],task={activity:a.id};
  const describe=(v:string)=>v==='now'?'Revisão após a entrega':v==='close'?'Revisão após o encerramento':'Sem revisão';
  const closed=Date.parse(r.end)<=Date.now()||a.status!=='published';
  const button=(label:string,action:string)=><button onClick={()=>act(action,task,label+'?')}>{label}</button>;
  const people=[...new Set(results.map(x=>x.username))];
  const audience:Row[]=g.people?.filter((m:Row)=>m.kind==='student'&&m.status==='active'&&(r.all||a.recipients?.includes(m.account_id)))??[];
  const pending=audience.filter(p=>!people.includes(p.username));
  return <details open={params.get('atividade')===a.id||undefined}><summary>{a.name} · {a.status==='draft'?'Rascunho':a.status==='archived'?'Arquivada':closed?!g.staff&&!results.length?'Atrasada':'Encerrada':g.staff?'Publicada':results.length?'Entregue':'Pendente'}</summary>
    <p>{date(r.start)} até {date(r.end)} · {a.size} {a.size===1?'questão':'questões'} · {r.minutes} min · {r.pause?'Pausa com relógio ativo':'Sem pausa'} · Aprovação {r.pass}% · {grade[r.grade]} · {describe(r.review)} · {r.limit} {r.limit===1?'tentativa':'tentativas'}. Sem pontos.</p>
    {g.staff?<>{a.deck&&<details><summary>Prévia e destinatários</summary><p>{r.all?'Toda a turma':!a.recipients?'Alunos selecionados pela equipe':g.people.filter((p:Row)=>a.recipients?.includes(p.account_id)).map((p:Row)=>p.username).join(', ')}</p>
      <Link className="row-link" to={'/professor/'+g.id+'/previa/'+a.id}>Prévia do aluno<span aria-hidden="true"> →</span></Link></details>}
      {!g.archived&&<>{can(4)&&button('Duplicar','duplicate')}
        {can(4)&&a.status==='draft'&&<Editor {...{a,g,act}}/>}
        {can(5)&&(a.status==='draft'?button('Publicar','publish'):a.status==='published'?button('Encerrar atividade','close'):a.status==='closed'&&button('Arquivar atividade','file'))}</>}</>:
      <><div className="result-band"><strong>{a.size} {a.size===1?'questão':'questões'}</strong>{r.minutes} minutos · Sem pontos</div>
      <p className="info-block"><b>Tentativas restantes · {r.limit-results.length}</b><br/>{describe(r.review)}</p>
      <p className="hint">Apenas você e os professores autorizados desta turma podem consultar sua entrega.</p>
        {!closed&&!g.archived&&results.length<r.limit&&Date.parse(r.start)<=Date.now()&&<button onClick={async()=>{
          const attempt=await act('start',task);
          if(attempt?.id)go('/quiz/'+attempt.id)
        }}>{results.length?'Refazer':'Iniciar atividade'}</button>}</>}
    {can(0)&&can(6)&&a.status!=='draft'&&<p>{audience.length-pending.length} de {audience.length} destinatários atuais entregaram. {pending.length>0&&'Sem entrega · '+pending.map(m=>m.username).join(', ')}</p>}
    {people.map(user=>{
      const rows=results.filter(x=>x.username===user);
      const scores=rows.map(x=>x.correct*100/a.size);
      const value=considered(rows as {username:string;correct:number|null}[],r.grade,a.size);
      return <section key={user}><h3>{user}</h3>{value!==null&&<p>Nota considerada {value.toFixed(1)}% · {value>=r.pass?'Aprovado':'Abaixo da meta'}</p>}
        {rows.map((x,i)=><div key={x.id}><p>{date(x.completed_at)} {x.correct!==null&&scores[i].toFixed(1)+'%'} {x.feedback}</p>
          {!g.staff?<Link to={'/resultado/'+x.id}>Consultar entrega</Link>:<>
            {x.responses?.map((v:Row,j:number)=><p key={j}>{x.deck[j].prompt} · {v.selected||'Em branco'} · {v.correct?'Acerto':'Erro'}</p>)}
            {can(6)&&!g.archived&&<NoteForm action="Comentar" label="Comentário ao aluno" submit={feedback=>act('feedback',{...task,attempt:x.id,feedback})}/>}</>}</div>)}</section>
    })}
  </details>
}

function Editor({g,a,act,others=[]}:{g:Row;a?:Row;act:Send;others?:Row[]}){
  const [bank,set]=useState<Question[]>([]);
  const [ids,select]=useState<string[]>(a?.deck.map((q:Question)=>q.id)||[]);
  const [belt,filter]=useState(''),[category,topic]=useState('');
  const [count,amount]=useState(10);
  const rows=bank.filter(q=>(!belt||q.introducedAt===belt)&&(!category||q.category===category));
  const local=(time:number)=>new Date(time-new Date(time).getTimezoneOffset()*60000).toISOString().slice(0,16);
  const r=a?.rules;
  return <details onToggle={async e=>{if(e.currentTarget.open&&!bank.length)set(await act('bank')||[])}}>
    <summary>{a?'Editar rascunho':'Novo simulado'}</summary>
    <form onSubmit={e=>{
      const fd=new FormData(e.currentTarget),f=fields(e);
      const rules={start:new Date(String(f.start)),end:new Date(String(f.end)),minutes:Number(f.minutes),limit:Number(f.limit),pass:Number(f.pass),review:f.review,grade:f.grade,random:!!f.random,options:!!f.options,pause:!!f.pause};
      const box=e.currentTarget.closest('details');
      void act('draft',{groups:fd.has('groups')?fd.getAll('groups'):undefined,activity:a?.id,data:{name:f.name,questions:ids,rules,students:fd.getAll('student')}}).then(ok=>{if(ok&&box)box.open=false})
    }}>
      <label>Nome do simulado<input name="name" required defaultValue={a?.name}/></label>
      <h3>Banco oficial</h3><label>Faixa<select onChange={e=>filter(e.target.value)}><option value="">Todas</option>{grades.map(v=><option value={v.id} key={v.id}>{v.name}</option>)}</select></label>
      <label>Categoria<select onChange={e=>topic(e.target.value)}><option value="">Todas</option>{Object.entries(categoryNames).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
      <label>Quantidade<input type="number" min="1" max="100" value={count} onChange={e=>amount(+e.target.value)}/></label>
      <button type="button" onClick={()=>select(shuffle(rows).slice(0,count).map(q=>q.id))}>Gerar seleção</button>
      <details><summary>Selecionar questões · {ids.length}</summary><div className="scroll">{rows.map(q=><label key={q.id}><input type="checkbox" checked={ids.includes(q.id)} onChange={e=>select(e.target.checked?[...ids,q.id]:ids.filter(id=>id!==q.id))}/>{q.prompt}</label>)}</div></details>
      <label>Disponível a partir de<input type="datetime-local" name="start" required defaultValue={local(r?Date.parse(r.start):Date.now()-60000)}/></label>
      <label>Prazo<input type="datetime-local" name="end" required defaultValue={local(r?Date.parse(r.end):Date.now()+604800000)}/></label>
      <label>Duração em minutos<input type="number" name="minutes" min="1" max="1440" required defaultValue={r?.minutes??30}/></label>
      <label>Tentativas<input type="number" name="limit" min="1" max="100" required defaultValue={r?.limit??1}/></label>
      <label>Aprovação (%)<input type="number" name="pass" min="0" max="100" required defaultValue={r?.pass??70}/></label>
      <label>Revisão<select name="review" defaultValue={r?.review??'close'}>{Object.entries(review).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label>Nota considerada<select name="grade" defaultValue={r?.grade}>{Object.entries(grade).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      {Object.entries({random:'Misturar questões',options:'Misturar alternativas',pause:'Permitir pausa sem parar o relógio'}).map(([k,v])=><label key={k}><input type="checkbox" name={k} defaultChecked={r?.[k]}/>{v}</label>)}
      <h3>Destinatários</h3><p>Deixe em branco para toda a turma.</p>
      {g.people.filter((p:Row)=>p.kind==='student'&&p.status==='active').map((p:Row)=><label key={p.account_id}><input name="student" type="checkbox" value={p.account_id} defaultChecked={a?.recipients?.includes(p.account_id)}/>{p.username}</label>)}
      {others.length>0&&<details><summary>Também criar em outras turmas</summary>{others.map(o=><label key={o.id}><input type="checkbox" name="groups" value={o.id}/>{o.name}</label>)}<p>Confira e publique o rascunho em cada turma.</p></details>}
      <button disabled={!ids.length}>Salvar rascunho</button>
    </form></details>
}
