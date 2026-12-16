import {useState,type FormEvent} from 'react';
import {categoryNames,type Question} from './domain';
import {grades,requirements} from './content';
import {studyMedia} from './studyMedia';
import {studyAsset} from './ui';
import {Link} from 'react-router-dom';
import VideoPlayer from './VideoPlayer';
import type {Row,Send} from './Portal';

type Source=Question&{title:string};
function sourceTitle(q:Source){
  return (q.kind==='video'?'Vídeo':'Imagem')+' · '+q.title+' · '+q.id;
}

export function MediaLibrary({data,send}:{data:Row;send:Send}){
  const [filter,setFilter]=useState('');
  const [format,setFormat]=useState('');
  const [selected,select]=useState('');
  const [editing,edit]=useState<Question>();
  const sources:Source[]=data.sources;
  const available=sources.filter(s=>(!format||s.kind===format)&&sourceTitle(s).toLowerCase().includes(filter.trim().toLowerCase()));
  const source=available.find(s=>s.id===selected);
  const usedBy=(items:Question[])=>items.filter(q=>(q.mediaSource??q.id)===source?.id&&(q.imagePath||q.mediaId));
  if(editing)return <Editor original={editing} sources={sources} send={send} close={()=>edit(undefined)}
    archived={data.archived.some((q:Question)=>q.id===editing.id)} draft={data.drafts.includes(editing)}/>;
  return <>
    <label>Tipo<select value={format} onChange={event=>{setFormat(event.target.value);select('')}}>
      <option value="">Todos os formatos</option><option value="video">Vídeo</option><option value="image">Imagem</option>
    </select></label>
    <label>Buscar demonstração<input type="search" value={filter} onChange={event=>setFilter(event.target.value)}/></label>
    <label>Arquivo<select value={source?.id??''} onChange={event=>select(event.target.value)}>
      <option value="">Selecionar demonstração ({available.length})</option>
      {available.map(s=><option key={s.id} value={s.id}>{sourceTitle(s)}</option>)}
    </select></label>
    {!available.length&&<p>Nenhum arquivo encontrado.</p>}
    {source&&<>
      <h2>{source.title}</h2>
      {source.imagePath&&<img className="library-image" src={studyAsset(source.imagePath)} alt="Ilustração da questão selecionada"/>}
      {source.clip&&<VideoPlayer key={source.id} media={studyMedia(source.clip)} maskEnabled/>}
      <p>{source.reference}</p>
      {(['bank','drafts','archived'] as const).map((key,index)=>{
        const items=usedBy(data[key]);
        return <section key={key}><h3>{['Questões publicadas','Rascunhos','Questões arquivadas'][index]} · {items.length}</h3>
          {items.map(q=><article key={q.id} className="delivery">
            <strong>{q.prompt} · v{q.version??1}</strong>
            <p>{q.reference}</p>
            <p>{q.mediaApproved&&q.author&&q.license?'Autorização registrada · '+q.author+' · '+q.license:'Sem autorização registrada para nova publicação'}</p>
            {q.clip&&<p>Trecho · {q.clip.start} s até {q.clip.end===undefined?'o final':q.clip.end+' s'}</p>}
            <button onClick={()=>edit(q)}>Editar questão</button>
          </article>)}
        </section>
      })}
    </>}
    <Link className="flow-back" to="/gestao/banco">Voltar ao banco oficial</Link>
  </>
}

export function OfficialBank({data,send,search}:{data:Row;send:Send;search:string}){
  const [chosen,select]=useState<Question|null>();
  const [draft,isDraft]=useState(false);
  const [revision,refresh]=useState(0);
  const [format,setFormat]=useState('');
  const archived:Question[]=data.archived;
  const drafts:Question[]=data.drafts;
  const published:Question[]=[...data.bank,...archived];
  function choose(q:Question|null,editing=false){
    select(q);
    isDraft(editing);
    refresh(n=>n+1);
  }
  return <section>
    <label>Tipo de questão<select value={format} onChange={e=>setFormat(e.target.value)}>
      <option value="">Todos os formatos</option><option value="text">Teoria</option><option value="image">Imagem</option><option value="video">Vídeo</option>
    </select></label>
    <details><summary>Relatos de erro · {data.reports.length}</summary>
    {!data.reports.length&&<p>Nenhum erro relatado.</p>}
    {data.reports.map((r:Row)=><details key={r.report_id}>
      <summary>{r.question_id} · Versão {r.version} · {r.decision==='review'?'Em revisão':r.decision==='keep'?'Versão mantida':'Novo relato'}</summary>
      <h3>{r.prompt}</h3><p>Gabarito da versão · {r.answer}</p>
      <p>Comentário recebido · {r.report}</p>
      <form onSubmit={e=>{
        e.preventDefault();
        const f=new FormData(e.currentTarget);
        void send('/manage',{action:'report',id:r.report_id,data:{note:f.get('note'),decision:f.get('decision')}});
      }}>
        <label>Nota de revisão<textarea name="note" maxLength={1000} defaultValue={r.note??''} required/></label>
        <label>Decisão<select name="decision" defaultValue={r.decision??'review'}>
          <option value="review">Encaminhar para revisão</option><option value="keep">Manter versão atual</option>
        </select></label>
        <button>Registrar análise</button>
      </form>
    </details>)}
    </details>
    <button className="button" onClick={()=>choose(null)}>Nova questão</button>
    <Link className="row-link" to="/gestao/midias">Arquivos e fontes<span aria-hidden="true">→</span></Link>
    {drafts.length>0&&<details><summary>Rascunhos · {drafts.length}</summary>
      {drafts.map(q=><button key={q.id} onClick={()=>choose(q,true)}>{q.prompt}</button>)}
    </details>}
    <label>Questão publicada ou arquivada<select value={!draft&&chosen?chosen.id:''} onChange={e=>{const v=published.find(q=>q.id===e.target.value);if(v)choose(v)}}>
      <option value="">Selecione uma questão</option>
      {published.filter(q=>q.id===chosen?.id||(!format||format===q.kind)&&(q.id+' '+q.prompt+' '+q.answer).toLowerCase().includes(search)).map(q=>
        <option key={q.id} value={q.id}>{archived.includes(q)?'Arquivada · ':''}{q.id} · {q.prompt}</option>)}
    </select></label>
    {chosen!==undefined&&<Editor key={revision} sources={data.sources} original={chosen} send={send} close={()=>select(undefined)}
      archived={archived.some(q=>q.id===chosen?.id)} draft={draft}/>}
  </section>
}

function Editor({original:q,send,close,archived,draft,sources}:{original:Question|null;send:Send;close:()=>void;archived:boolean;draft:boolean;sources:Source[]}){
  const [source,setSource]=useState(q?.mediaSource??(q?.mediaId||q?.imagePath?q.id:''));
  const [approved,approve]=useState(q?.mediaApproved===true);
  const [author,setAuthor]=useState(q?.author??'');
  const [license,setLicense]=useState(q?.license??'');
  const [archive,toggle]=useState(archived);
  const selected=sources.find(v=>v.id===source);
  const clip=selected?.clip;
  const [start,setStart]=useState(String(q?.clip?.start??clip?.start??0));
  const [end,setEnd]=useState(String(q?.clip?.end??clip?.end??''));
  const ready=clip&&Number(start)>=clip.start&&(!end||Number(end)>Number(start)&&Number(end)<=(clip.end??Infinity));
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const publish=(event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='bank';
    const f=new FormData(event.currentTarget);
    const options=f.getAll('option').map(v=>String(v).trim());
    const data={
      version:q?.version??(q&&!draft?1:0),prompt:f.get('prompt'),options,answer:options[Number(f.get('answer'))],
      requirementId:f.get('requirement'),reference:f.get('reference'),explanation:f.get('explanation'),
      mediaSource:source,mediaApproved:approved,archived:archive,
      author:f.get('author'),license:f.get('license'),start:clip?Number(start):undefined,end:clip&&end?Number(end):undefined
    };
    const result=await send('/manage',{id:q?.id??null,action:publish?'bank':'saveDraft',data},
      publish?'Aplicar esta versão às próximas seleções? As tentativas anteriores serão preservadas.':undefined);
    if(result)close();
  }
  return <form onSubmit={submit}>
    <h2>Editor de questão</h2>
    <label>Programa e requisito<select name="requirement" defaultValue={q?.requirementId??''} required>
      <option value="">Escolha um requisito da FMJ</option>
      {requirements.map(r=><option key={r.id} value={r.id}>{grades.find(g=>g.id===r.gradeId)?.name} · {categoryNames[r.category]} · {r.description}</option>)}
    </select></label>
    <label>Enunciado<input name="prompt" defaultValue={q?.prompt} required maxLength={1000}/></label>
    {[0,1,2,3].map(i=><label key={i}>Alternativa {'ABCD'[i]}<input name="option" defaultValue={q?.options[i]} required maxLength={500}/></label>)}
    <label>Resposta correta<select name="answer" defaultValue={q?q.options.indexOf(q.answer):''} required>
      <option value="">Escolha a letra</option>
      {[0,1,2,3].map(i=><option key={i} value={i}>{'ABCD'[i]}</option>)}
    </select></label>
    <label>Explicação<textarea name="explanation" defaultValue={q?.explanation} required maxLength={2000}/></label>
    <h3>Mídia e referência</h3>
    <label>Mídia<select value={source} onChange={e=>{
      const next=sources.find(v=>v.id===e.target.value)?.clip;
      setSource(e.target.value);approve(false);setAuthor('');setLicense('');setStart(String(next?.start??0));setEnd(String(next?.end??''));
    }}>
      <option value="">Somente texto</option>
      {sources.filter(s=>!s.scope||q?.scope).map(s=><option key={s.id} value={s.id}>{sourceTitle(s)}</option>)}
    </select></label>
    <label>Referência e atribuição<input name="reference" defaultValue={q?.reference} required maxLength={500}/></label>
    {selected&&<fieldset key={source} className="editor-media"><legend>Conferência editorial</legend>
      {selected.imagePath&&<img alt="Prévia da ilustração" src={studyAsset(selected.imagePath)}/>}
      {clip&&<>
        <label>Início em segundos<input type="number" step="0.1" min={clip.start} max={clip.end} value={start} required onChange={e=>setStart(e.target.value)}/></label>
        <label>Fim em segundos<input type="number" step="0.1" min={Number(start)+0.1} max={clip.end} value={end} required={clip.end!==undefined} onChange={e=>setEnd(e.target.value)}/></label>
        {ready&&<VideoPlayer key={source+start+'-'+end} media={studyMedia({...clip,start:Number(start),end:end?Number(end):undefined})} maskEnabled/>}
      </>}
      <label>Autoria da mídia<input name="author" maxLength={200} value={author} onChange={e=>setAuthor(e.target.value)}/></label>
      <label>Licença ou autorização de uso<input name="license" maxLength={500} value={license} onChange={e=>setLicense(e.target.value)}/></label>
      <p>Registre a autoria e a licença para publicar. Somente trechos da demonstração cadastrada podem ser usados.</p>
    </fieldset>}
    {source&&<><label><input type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/>Autorização de uso verificada</label>
      {!approved&&<p>Sem autorização, mantenha a questão em rascunho. Nenhum arquivo será redistribuído.</p>}</>}
    <label><input type="checkbox" checked={archive} onChange={e=>toggle(e.target.checked)}/>Arquivar questão</label>
    <button type="button" onClick={close}>Cancelar</button>
    <button value="draft">Salvar rascunho</button>
    <button value="bank" disabled={!!source&&!archive&&(!approved||!author.trim()||!license.trim())}>{archive?'Arquivar versão':'Publicar versão'}</button>
  </form>
}
