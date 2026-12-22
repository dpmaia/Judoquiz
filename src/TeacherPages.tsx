import {useState} from 'react';
import {classReport,considered,gradeLabels,type Submission} from './report';
import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom';
import {FlowPage,RowLink} from './FlowPage';
import {fields,usePanel,Denied,type Row} from './Portal';
import {media} from './content';
import {studyMedia} from './studyMedia';
import {studyAsset} from './ui';
import VideoPlayer from './VideoPlayer';
import type {Question} from './domain';

const rights=['Ver alunos','Convidar alunos','Aprovar matrículas','Remover alunos','Criar simulados','Publicar simulados','Consultar notas','Ver respostas individuais','Editar dados da turma','Convidar professores'];

export function TeacherPage({mode}:{mode:'home'|'activities'|'results'|'rights'|'preview'}){
  const {data,send,status}=usePanel('/classes');
  const {groupId,personId,activityId}=useParams();
  const go=useNavigate();
  const [params]=useSearchParams();
  const [filter,setFilter]=useState('');
  const groups:Row[]=data?.classes.filter((c:Row)=>c.staff)??[];
  const group=groups.find(c=>c.id===groupId);
  const person=group?.people.find((p:Row)=>p.account_id===personId&&p.kind==='assistant'&&p.status==='active');
  const task=group?.activities.find((a:Row)=>a.id===activityId);
  const back=group?'/turmas?turma='+group.id:'/turmas';
  const denied=!data?.staff||mode==='rights'&&(!group?.mine||!person||group.archived)||mode==='preview'&&!task?.deck;
  if(data&&denied)return <Denied/>;
  if(!data)return <FlowPage title="Área do professor" section="PROFESSOR　 /　 TURMAS" aside={null}>
    {status}
  </FlowPage>;
  if(mode==='rights'&&group&&person){
    return <FlowPage title={'Permissões de '+person.username} section="PROFESSOR　 /　 DECISÕES DA V1"
      back={back} subtitle={group.name+' · Auxiliar'} aside={<>
        <h2>Apenas nesta turma</h2><p>Cada permissão é independente. Só o responsável pode arquivar, reativar, excluir ou transferir a turma. Um auxiliar não pode ampliar as próprias permissões.</p><Link to="/turmas">Minhas turmas →</Link>
      </>}>
      {status}
      <form onSubmit={async event=>{
        const f=fields(event);
        const ok=await send('/classes/'+group.id+'/rights',{user:person.username,rights:rights.map((_,i)=>!!f[i])},'Salvar permissões desta turma?');
        if(ok)go(back);
      }}>
        {rights.map((label,i)=><label className="right" key={i}><input type="checkbox" name={String(i)} defaultChecked={person.rights[i]}/>{label}</label>)}
        <button>Salvar permissões</button>
      </form>
      <Link className="button secondary" to={back}>Cancelar</Link>
    </FlowPage>
  }
  if(mode==='preview'&&task)return <Preview task={task} back={back}/>;
  const results=mode==='results';
  if(results&&params.has('atividade')){
    const group=groups.find(g=>g.activities.some((a:Row)=>a.id===params.get('atividade')&&a.results));
    const task=group?.activities.find((a:Row)=>a.id===params.get('atividade'));
    if(group&&task)return <Report key={params.toString()} group={group} task={task}/>;
    return <FlowPage title="Acesso negado" section="PROFESSOR　 /　 ENTREGAS" aside={null}><p role="alert">Entrega não disponível nesta turma.</p></FlowPage>;
  }
  const title=mode==='home'?'Área do professor':results?'Entregas da turma':'Simulados';
  return <FlowPage title={title} section={mode==='home'?'PROFESSOR　 /　 GESTÃO DE TURMAS':'PROFESSOR　 /　 SIMULADOS E NOTAS'} back={mode==='home'?'':'/professor'}
    subtitle={mode==='home'?'Confira as pendências das turmas que você administra.':results?'Selecione uma atividade para consultar as entregas.':'Crie uma atividade ou continue um rascunho.'}
    aside={<><h2>{results?'Resultados básicos':'Papéis por turma'}</h2><p>{results?'Uma entrega com zero acertos é diferente de uma atividade que ainda não foi enviada. Somente docentes autorizados acessam os detalhes.':'As permissões de auxiliar são definidas por turma. Seu estudo individual permanece privado.'}</p><Link to="/turmas">Minhas turmas →</Link></>}>
    {mode==='home'?<>
      <Link className="button" to="/turmas?nova=1">Criar turma</Link>
      {groups.map(g=><RowLink key={g.id} to={'/turmas?turma='+g.id} title={g.name} image={g.image} hint={g.archived?'Arquivada':[
        g.mine?'Responsável':'Auxiliar',
        (g.mine||g.rights[0])&&g.people.filter((p:Row)=>p.status==='active'&&p.kind==='student').length+' alunos',
        (g.mine||g.rights[2])&&g.people.filter((p:Row)=>p.status==='requested').length+' pedidos de entrada'
      ].filter(Boolean).join(' · ')}/>)}
      <RowLink to="/turmas" title="Minhas turmas" hint="Convites, matrículas e equipe docente"/>
      <RowLink to="/professor/simulados" title="Simulados" hint="Rascunhos e atividades publicadas"/>
      <RowLink to="/professor/entregas" title="Entregas" hint="Consulte os resultados autorizados"/>
    </>:<>
      {!results&&<div className="chips" aria-label="Filtrar atividades">
        {Object.entries({'':'Todos',draft:'Rascunhos',published:'Ativos',closed:'Encerrados',archived:'Arquivados'}).map(([key,label])=>
          <button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}
      </div>}
      {!groups.length&&<p>Nenhuma turma disponível.</p>}
      {groups.map(c=><section key={c.id}>
        <h2>{c.name}{c.archived?' · Arquivada':''}</h2>
        {!c.activities.some((a:Row)=>results?a.status!=='draft'&&a.results:!filter||a.status===filter)&&<p>Nenhuma atividade disponível.</p>}
        {c.activities.filter((a:Row)=>!filter||a.status===filter).map((a:Row)=>results?
          a.status!=='draft'&&a.results&&<RowLink key={a.id} title={a.name} hint={a.results.length+' tentativas entregues'} to={'/professor/entregas?atividade='+a.id}/>:
          <RowLink key={a.id} to={'/turmas?turma='+c.id+'&atividade='+a.id} title={a.name} hint={a.status==='draft'?'Rascunho':a.status==='published'?'Publicada':a.status==='archived'?'Arquivada':'Encerrada'}/>)}
        <Link to={'/turmas?turma='+c.id}>Abrir turma →</Link>
      </section>)}
    </>}
  </FlowPage>
}
function Preview({task,back}:{task:Row;back:string}){
  const [index,set]=useState(0);
  const q:Question=task.deck[index];
  const item=q.clip??media.find(m=>m.id===q.mediaId);
  return <FlowPage title="Prévia do aluno" section="PROFESSOR　 /　 SIMULADOS E NOTAS" back={back}
    subtitle={'Questão '+(index+1)+' de '+task.deck.length} aside={<><h2>{task.name}</h2><p>{task.rules.minutes} minutos · {task.rules.limit} tentativa(s). Esta prévia não registra uma entrega.</p></>}>
    <h2>{q.prompt}</h2>
    {item&&<VideoPlayer key={q.id} media={studyMedia(item)} maskEnabled/>}
    {q.imagePath&&<img src={studyAsset(q.imagePath)} alt="Demonstração para identificar"/>}
    <fieldset className="preview" key={q.id}><legend>Escolha uma resposta</legend>
      {q.options.map(option=><label className="right" key={option}><input name="preview" type="radio"/>{option}</label>)}
    </fieldset>
    {index+1<task.deck.length&&<button className="button" onClick={()=>set(index+1)}>Próxima questão</button>}
    {index>0&&<button onClick={()=>set(index-1)}>Questão anterior</button>}
    <Link className="button secondary" to={back}>Voltar à turma</Link>
  </FlowPage>
}

type Delivery=Submission & {id:string;seconds:number;feedback:string;responses?:Row[];deck?:Question[]};
const percent=(score:number)=>score.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
const duration=(seconds:number)=>seconds==null?'':Math.floor(seconds/60)+' min '+seconds%60+' s';

function Report({group,task}:{group:Row;task:Row}){
  const [params]=useSearchParams();
  const [search,filter]=useState('');
  const [below,setBelow]=useState(false);
  const canList=group.mine||group.rights[0];
  const canGrade=group.mine||group.rights[6];
  const audience:string[]=canList?group.people.filter((p:Row)=>p.kind==='student'&&p.status==='active'&&(task.rules.all||task.recipients.includes(p.account_id))).map((p:Row)=>p.username):[];
  const rows:Delivery[]=task.results;
  const {pending,delivered,mean,submitted}=classReport(audience,rows,task.rules.grade,task.size);
  const base='/professor/entregas?atividade='+task.id;
  const slug='PROFESSOR　 /　 SIMULADOS E NOTAS';
  const user=params.get('aluno');
  const pendingOnly=canList&&params.has('pendentes');
  const names=pendingOnly?pending:[...submitted.keys(),...pending];
  const score=(name:string)=>considered(submitted.get(name)??[],task.rules.grade,task.size);
  const pass=task.rules.pass;
  const selected=names.filter(name=>name.includes(search.toLowerCase())&&(!below||(score(name)??Infinity)<pass));
  if(user&&names.includes(user)){
    const entries=rows.filter(r=>r.username===user);
    const entry=entries.find(r=>r.id===params.get('tentativa'));
    const student=base+'&aluno='+encodeURIComponent(user);
    if(entry?.responses&&entry.deck){
      return <FlowPage title={'Tentativa '+(entries.indexOf(entry)+1)} section={slug} back={student}
        subtitle={user+' · '+task.name} aside={<><h2>Acesso docente</h2><p>Somente respostas desta atividade. A revisão do aluno segue as regras de liberação.</p><Link to={base}>Voltar às entregas <span aria-hidden="true">→</span></Link></>}>
        <div className="result-band">{canGrade&&entry.correct!==null&&<strong>{percent(100*entry.correct/task.size)}</strong>}{duration(entry.seconds)}</div>
        {entry.responses.map((answer,i)=>{
          const q=entry.deck![i];
          return <article key={q.id} className="delivery">
            <b>{i+1}. {q.prompt}</b>
            <p>Resposta do aluno · {answer.selected||'Em branco'}</p>
            <p>{answer.correct?'Correta':'Resposta correta · '+q.answer}</p>
            <p>{q.explanation}</p><small>Versão {q.version??1} · {q.reference}</small>
          </article>
        })}
      </FlowPage>
    }
    const grade=score(user);
    return <FlowPage title={user} subtitle={group.name+' · '+task.name} section={slug} back={base}
      aside={<><h2>Limite de acesso</h2><p>Você vê somente as entregas desta atividade. O estudo individual é privado.</p><Link to={base}>Voltar às entregas <span aria-hidden="true">→</span></Link></>}>
      {grade!==null&&<div className="result-band"><strong>{percent(grade)}</strong>Nota considerada · {gradeLabels[task.rules.grade]} · {grade>=pass?'Aprovado':'Abaixo da meta'}</div>}
      {!entries.length&&<p>Sem entrega. Nenhuma nota foi atribuída.</p>}
      {grade===0&&<p>Entrega registrada com zero acertos.</p>}
      {entries.map((r,i)=>{
        const hint=[canGrade&&r.correct!==null&&r.correct+'/'+task.size,duration(r.seconds),r.feedback].filter(Boolean).join(' · ');
        return r.responses?<RowLink key={r.id} to={student+'&tentativa='+r.id} title={'Tentativa '+(i+1)} hint={hint}/>:
          <p className="delivery" key={r.id}>Tentativa {i+1} · {hint}</p>
      })}
      <p>Limite de {task.rules.limit} tentativa(s) · Aprovação em {pass}%</p>
      <Link to={'/turmas?turma='+group.id+'&atividade='+task.id}>Ver detalhes da atividade →</Link>
    </FlowPage>
  }
  return <FlowPage title={pendingOnly?'Entregas pendentes':'Entregas da turma'} section={slug}
    subtitle={task.name+' · '+group.name} back={pendingOnly?base:'/professor/entregas'}
    aside={<><h2>Resultados básicos</h2><p>Uma entrega com zero acertos é diferente de uma atividade que ainda não foi enviada.</p>
      <p>A média usa uma nota por destinatário atual com entrega, conforme a regra da atividade. Ausências ficam fora do cálculo.</p>
      <Link to="/turmas">Minhas turmas →</Link></>}>
    {canList&&!pendingOnly&&<div className="result-band">
      <strong>{delivered.length} de {audience.length} {audience.length===1?'entrega':'entregas'}</strong>
      {canGrade&&mean!==null&&<span>Média das entregas · {percent(mean)}</span>}
      <span>{audience.length?percent(delivered.length*100/audience.length)+' de conclusão · ':''}{pending.length} pendentes · Até {new Date(task.rules.end).toLocaleDateString('pt-BR')}</span>
    </div>}
    {canList&&<Link className="flow-back" to={pendingOnly?base:base+'&pendentes=1'}>{pendingOnly?'Ver todas as entregas':'Entregas pendentes'}</Link>}
    <label>Buscar aluno<input type="search" placeholder="Nome de usuário" value={search} onChange={e=>filter(e.target.value)}/></label>
    {canGrade&&!pendingOnly&&<label><input type="checkbox" checked={below} onChange={e=>setBelow(e.target.checked)}/>Abaixo da meta de {pass}%</label>}
    {!selected.length&&<p>Nenhum participante nesta seleção.</p>}
    {selected.map(name=>{
      const grade=score(name);
      const hint=!submitted.has(name)?'Pendente · Sem tentativa':'Entregue'+(grade===null?'':' · '+percent(grade)+(grade<pass?' · Abaixo da meta':''));
      return <RowLink key={name} to={base+'&aluno='+encodeURIComponent(name)} title={name} hint={hint+(!audience.includes(name)&&canList?' · Fora da lista atual':'')}/>
    })}
  </FlowPage>
}
