import {confirmAction} from './confirmation';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { categoryNames, type Category, type Grade, type QuizConfig, type Question, type Response, type Result } from './domain';
import { grades, questions, requirements } from './content';
import { categoryBreakdown, eligible, indexQuestions, loadResults, prepare, questionMedia, saveResult, score } from './quiz';
import { studyMedia } from './studyMedia';
import { ActionLink, Belt, GradeMark, Icon, TextLink, studyAsset } from './ui';
import { AccountListPage, AccountPage, beltName } from './AccountPages';
import { accountsEnabled, AccountProvider, api, ApiError, useAccount } from './accountApi';
import type { Account, Attempt, GradedResult } from './domain';
import { progression, virtualGrades, whiteBelt } from './progression';
import {ClassPage} from './ClassPage';
import {FlowPage,RowLink} from './FlowPage';
import {Management,Access,Marks,Landing,LevelPage,MyLevel,About} from './Portal';
import {TeacherPage} from './TeacherPages';
import VideoPlayer from './VideoPlayer';

const categories = Object.keys(categoryNames) as Category[];
const modeName = {simulado: 'Simulado', treino: 'Treino livre'};
const sessionPath = (config: QuizConfig) => config.mode === 'treino' ? '/treino' : '/simulado/' + config.gradeId;
const plural = (count: number, one: string, many: string) => count + ' ' + (count === 1 ? one : many);
const preview = questions.find(question => question.id === 'bc-rei-1')!;

function Layout({children}: {children: ReactNode}) {
  const {pathname, search, state} = useLocation();
  const navigate = useNavigate();
  const main = useRef<HTMLElement>(null);
  const previous = useRef('');
  const route = pathname.startsWith('/resultado/') || ['/requisitos','/conta','/professor/entregas'].includes(pathname) ? pathname + search :
    pathname==='/historico' && new URLSearchParams(search).has('filtrar') ? '/historico?filtrar' : pathname;
  const {account}=useAccount();
  const quiz = pathname === '/quiz'||pathname.startsWith('/quiz/');
  const config = quiz ? state as QuizConfig | undefined : undefined;
  const simulation = pathname === '/faixas' || pathname.startsWith('/simulado/') || (pathname.startsWith('/resultado/') && state?.config?.mode !== 'treino');
  const training = pathname === '/treino' || (pathname.startsWith('/resultado/') && state?.config?.mode === 'treino');

  useEffect(() => {
    if (previous.current && previous.current !== route) {
      if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
      if (main.current) main.current.scrollTop = 0;
      main.current?.querySelector<HTMLElement>('h1')?.focus({preventScroll: true});
    }
    previous.current = route;
  }, [route]);

  return <>
    <a className="skip-link" href="#conteudo" onClick={event => {
      event.preventDefault();
      main.current?.focus();
    }}>Ir para o conteúdo</a>
    <header className={'topbar' + (quiz ? ' session-header' : '')}>
      <div className="wrap topbar-inner">
        {quiz ? <>
          {pathname === '/quiz' ? <button className="text-link" onClick={async () => {
            if (await confirmAction('O progresso desta rodada local será perdido.', 'Sair do estudo?')) {
              navigate(config?.mode === 'treino' ? '/treino' : '/faixas');
            }
          }}>Sair</button> : <button className="text-link" form="sair-rodada" onClick={event=>{
            if(!event.currentTarget.form)navigate('/conta');
          }}>Sair</button>}
          <strong>{config ? modeName[config.mode] : 'Estudo'}</strong>
        </> : <>
          <Link className="brand" to="/" aria-label="Judô Quiz, início">
            <span className="judogi" aria-hidden="true"/>JudoQuiz
          </Link>

          <NavLink className="mobile-requirements" to="/requisitos"><Icon name="book" size={17}/>Requisitos</NavLink>
          {accountsEnabled && <NavLink className="account-link" to="/conta">{account?<><span>Conta</span><b className="avatar">{account.username.slice(0,2).toUpperCase()}</b></>:"Entrar"}</NavLink>}
          {account?.role==='admin'&&pathname.startsWith('/gestao')?<nav className="study-nav staff-nav" aria-label="Administração">
            <NavLink end to="/gestao">Painel</NavLink><NavLink to="/gestao/usuarios">Usuários</NavLink><NavLink to="/gestao/banco">Banco oficial</NavLink>
          </nav>:account&&pathname.startsWith('/professor')?<nav className="study-nav staff-nav" aria-label="Área do professor">
            <NavLink end to="/professor">Início</NavLink><NavLink to="/turmas">Turmas</NavLink>
            <NavLink to="/professor/simulados">Simulados</NavLink><NavLink to="/professor/entregas">Entregas</NavLink>
          </nav>:account?<nav className="study-nav" aria-label="Navegação principal">
            <NavLink to="/">Início</NavLink><NavLink to="/faixas">Estudar</NavLink><NavLink to="/turmas">Turmas</NavLink><NavLink to="/historico">Histórico</NavLink><NavLink to="/requisitos">Requisitos</NavLink>
          </nav>:<nav className={'nav' + (pathname === '/' ? ' nav-home' : '')} aria-label="Navegação principal">
            <Link to="/faixas" aria-current={simulation ? 'page' : undefined}>Simulado</Link>
            <Link to="/treino" aria-current={training ? 'page' : undefined}>Treino livre</Link>
            <NavLink className="nav-requirements" to="/requisitos">Requisitos</NavLink>
          </nav>}
        </>}
      </div>
    </header>
    <main id="conteudo" tabIndex={-1} ref={main}>{children}</main>
    <footer><div className="wrap">Projeto independente. O Judô Quiz não representa um exame oficial da FMJ.</div></footer>
  </>;
}

function Home() {
  return <>
    <section className="hero">
      <div className="wrap hero-inner">
        <div className="hero-layout">
          <div className="hero-copy">
            <h1 tabIndex={-1}>Estude para a sua faixa de judô</h1>
            <p>Pratique teoria e reconhecimento de técnicas. Veja onde você errou e o que revisar.</p>
            <p className="hero-facts">{grades.length} faixas / {questions.length} questões</p>
            <div className="actions">
              <ActionLink to="/faixas" className="highlight">Escolher faixa</ActionLink>
              <ActionLink to="/treino" className="secondary hero-train">Abrir treino livre</ActionLink>
            </div>
          </div>
          <div className="quiz-preview">
            <div className="preview-top"><GradeMark grade={grades[0]}/><span className="badge">Prévia</span></div>
            <div className="preview-body">
              <p>{preview.prompt}</p>
              <div className="preview-media"><img src={studyAsset(preview.imagePath!)} alt="Sequência ilustrada de uma saudação do judô" width={222} height={188}/></div>
              <div className="preview-options"><span>A · {preview.options[1]}</span><span>B · {preview.options[0]}</span></div>
            </div>
          </div>
        </div>
        <div className="hero-links">
          <div className="hero-mobile-train"><TextLink to="/treino">Abrir treino livre</TextLink></div>
          <TextLink to="/requisitos">Consultar requisitos</TextLink>
          <span>Da branca/cinza à marrom</span>
        </div>
      </div>
    </section>
    <section className="wrap graduation-preview">
      <div className="section-head"><h2>Graduações</h2><TextLink to="/faixas">Ver todas as faixas</TextLink></div>
      <ul>{grades.map(grade => <li key={grade.id}>
        <Link to={'/simulado/' + grade.id}><Belt colors={grade.colors}/><span>{grade.name}</span></Link>
      </li>)}</ul>
    </section>
  </>;
}

function PageIntro({title, children}: {title: string; children?: ReactNode}) {
  return <div className="page-intro"><h1 tabIndex={-1}>{title}</h1>{children && <p>{children}</p>}</div>;
}

function GradeDirectory({catalog=false}:{catalog?:boolean}){
  const {account}=useAccount();
  return <FlowPage guest section={catalog?'ALUNO　 /　 ESTUDO E CONTA':'ALUNO　 /　 ESTUDO'} back="/"
    title={catalog?'Requisitos por faixa':'Escolha a faixa'}
    subtitle={catalog?'Selecione a graduação que pretende estudar.':'Só o simulado oficial da sua faixa virtual altera o saldo.'}
    aside={<><h2>Programa da FMJ</h2><p>A branca usa o conteúdo inicial da branca/cinza. As graduações incluem os requisitos das faixas anteriores.</p>
      <RowLink to={catalog?'/faixas':'/requisitos'} title={catalog?'Simulado por faixa':'Requisitos por faixa'}/>
      <RowLink title="Treino livre" to="/treino" hint="Estudar por tema, sem pontos"/>
    </>}>
    <nav className="belt-directory" aria-label="Graduações">
      {virtualGrades.map(g=><Link key={g.id} aria-current={account?.gradeId===g.id?'true':undefined}
        to={catalog?'/requisitos?faixa='+g.id:'/simulado/'+g.id}>
        <GradeMark grade={g}/><small>{g.id===whiteBelt.id?'Virtual':g.kyu+'º Kyû'}　→</small>
      </Link>)}
    </nav>
  </FlowPage>
}
function GradeSelection() {
  const {account} = useAccount();
  if(accountsEnabled)return <GradeDirectory/>;
  return <section className="wrap page">
    <PageIntro title="Escolha a faixa">A graduação escolhida orienta as questões do simulado.</PageIntro>
    <div className="section-head"><span className="data-label">Do 11º ao 1º Kyû</span><TextLink to="/requisitos">Consultar requisitos</TextLink></div>
    {account && <div className="actions account-grade"><Link className="button secondary" to="/treino">Treino livre</Link>
      <ActionLink to={'/simulado/' + whiteBelt.id}>Simulado da faixa Branca</ActionLink>
    </div>}
    <ul className="grade-grid">{grades.map(grade => <li key={grade.id}>
      <Link to={'/simulado/' + grade.id}>
        <Belt colors={grade.colors}/>
        <span><strong>{grade.name}</strong><small>{grade.kyu}º Kyû</small></span>
        <Icon name="arrow"/>
      </Link>
    </li>)}</ul>
  </section>;
}

function GradeSelect({grade, onChange, id}: {grade: Grade; onChange: (id: string) => void; id: string}) {
  return <div className="grade-select">
    <Belt colors={grade.colors}/>
    <select id={id} value={grade.id} onChange={event => onChange(event.target.value)}>
      {grade.id === whiteBelt.id && <option value={whiteBelt.id}>Branca · faixa virtual</option>}
      {grades.map(option => <option value={option.id} key={option.id}>{option.name} · {option.kyu}º Kyû</option>)}
    </select>
    <Icon name="down"/>
  </div>;
}

function Catalog() {
  const [params, setParams] = useSearchParams();
  const grade = grades.find(item => item.id === params.get('faixa')) ?? grades[0];
  const gradeLink = (id: string) => '/requisitos?faixa=' + id;
  if(accountsEnabled){
    const current=virtualGrades.find(item=>item.id===params.get('faixa'));
    if(!current)return <GradeDirectory catalog/>;
    const earlier=params.has('anteriores')&&grade.order>0;
    return <FlowPage guest section="ALUNO　 /　 ESTUDO E CONTA"
      back={earlier?gradeLink(grade.id):'/requisitos'} title={earlier?'Requisitos anteriores':current.name}
      subtitle={current.id===whiteBelt.id?'Faixa virtual · Conteúdo inicial da branca/cinza':earlier?'Programa cumulativo até '+grades[grade.order-1].name:grade.kyu+'º Kyû · FMJ, art. 8º, p. '+grade.page+' · Programa curricular'}
      aside={<><h2>Conteúdo da graduação</h2><p>A lista segue o programa da FMJ. As técnicas complementares ficam no treino livre e não entram no simulado oficial.</p>
        <Link to="/requisitos">Ver todas as faixas →</Link></>}>
      {earlier?grades.slice(0,grade.order).map(g=><section key={g.id}>
        <h2><GradeMark grade={g}/></h2><RequirementList grade={g}/>
      </section>):<RequirementList grade={grade}/>}
      {earlier?<Link className="button" to={gradeLink(grade.id)}>Voltar à {grade.name}</Link>:<>
        <Link className="button" to={'/simulado/'+current.id}>Estudar esta faixa</Link>
        {grade.order>0&&<RowLink title="Requisitos anteriores" hint="O programa é cumulativo." to={gradeLink(grade.id)+'&anteriores=1'}/>}
      </>}
    </FlowPage>
  }
  return <section className="wrap page">
    <PageIntro title="Requisitos por faixa">Consulte o programa de graduação descrito no art. 8º do regulamento da FMJ.</PageIntro>
    <div className="catalog-layout">
      <div className="catalog-select">
        <label className="field-title" htmlFor="catalog-grade">Faixa consultada</label>
        <GradeSelect grade={grade} id="catalog-grade" onChange={id => setParams({faixa: id})}/>
      </div>
      <nav className="catalog-nav" aria-label="Faixa consultada">
        <h2>Faixa consultada</h2>
        {grades.map(item => <Link to={gradeLink(item.id)} key={item.id} aria-current={item.id === grade.id ? 'page' : undefined}>
          <GradeMark grade={item}/><small>{item.kyu}º Kyû</small>
        </Link>)}
      </nav>
      <div className="catalog-detail">
        <h2>{grade.name}</h2>
        <p className="muted">{grade.kyu}º Kyû · FMJ, art. 8º, p. {grade.page}</p>
        <RequirementList grade={grade}/>
        <p className="hint">O programa é cumulativo e inclui as faixas anteriores, quando houver.</p>
        {grade.order > 0 && <details className="earlier-requirements">
          <summary>Consultar requisitos das faixas anteriores</summary>
          {grades.slice(0, grade.order).map(earlier => <section key={earlier.id}>
            <h3><GradeMark grade={earlier}/></h3><RequirementList grade={earlier}/>
          </section>)}
        </details>}
        <ActionLink to={'/simulado/' + grade.id}>Configurar simulado</ActionLink>
      </div>
    </div>
  </section>;
}

function RequirementList({grade}: {grade: Grade}) {
  return <dl className="requirement-list">{requirements.filter(item => item.gradeId === grade.id).map(item =>
    <div key={item.id}><dt>{categoryNames[item.category]}</dt><dd>{item.description}</dd></div>)}</dl>;
}

function ConfigPage({training = false}: {training?: boolean}) {
  const {gradeId} = useParams();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState(gradeId ?? grades[0].id);
  const [count, setCount] = useState(10);
  const [cumulative, setCumulative] = useState(true);
  const [selected, setSelected] = useState<Category[]>([]);
  const {account, token, checking, error: sessionError} = useAccount();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const grade = virtualGrades.find(item => item.id === chosen) ?? grades[0];
  const official=!training&&account?.gradeId===grade.id;
  const config: QuizConfig = {gradeId: grade.id, count, cumulative:official||cumulative, categories: official?[]:selected, mode: training ? 'treino' : 'simulado'};
  const key=JSON.stringify(config);
  const [inventory,setInventory]=useState<{key:string;count:number}>();
  useEffect(()=>{
    if(!accountsEnabled||count<1||count>100)return;
    let current=true;
    api<{count:number}>(token?'/attempts/availability':'/practice/availability',token,'POST',JSON.parse(key)).then(r=>{
      if(current){setInventory({key,count:r.count});setError('')}
    }).catch(e=>{if(current)setError(e.message)});
    return ()=>{current=false};
  },[key,token]);
  const counting=accountsEnabled&&inventory?.key!==key;
  const available=accountsEnabled&&inventory?.key===key?inventory.count:eligible(config).length;
  const short = available < count;
  const label = training ? 'Iniciar treino' : 'Iniciar simulado';
  function toggle(category: Category) {
    setSelected(items => items.includes(category) ? items.filter(item => item !== category) : [...items, category]);
  }
  async function start() {
    if (!available || starting || (!training && checking)) return;
    setError('');
    if (!accountsEnabled) {
      navigate('/quiz', {state: config});
      return;
    }
    setStarting(true);
    try {
      const attempt = await api<Attempt>(token?'/attempts':'/practice', token, 'POST', {...config,available});
      if(token)navigate('/quiz/'+attempt.id);
      else navigate('/quiz',{state:{...config,visitor:attempt}});
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setStarting(false);
    }
  }

  return <section className="wrap page config-page">
    {!training && <TextLink to="/faixas" back>Voltar às faixas</TextLink>}
    <PageIntro title={training ? 'Treino livre' : 'Configure o simulado'}>
      {training ? 'Pratique por tema com feedback imediato. O treino pode incluir técnicas complementares.' : 'Escolha o conteúdo e a duração da rodada.'}
    </PageIntro>
    <form className="config-layout" onSubmit={event => {
      event.preventDefault();
      void start();
    }}>
      <div className="settings">
        <div className="field">
          <label className="field-title" htmlFor="config-grade">Faixa pretendida</label>
          <GradeSelect id="config-grade" grade={grade} onChange={setChosen}/>
        </div>
        {official?<p>Simulado oficial da faixa atual. Todo o conteúdo obrigatório participa do sorteio. Cada acerto soma 10 pontos e cada erro desconta 15, com saldo mínimo zero.</p>:<fieldset className="field">
          <legend>Categorias</legend>
          <div className="chips">{categories.map(category => <button type="button" key={category} className="chip"
            aria-pressed={selected.includes(category)} onClick={() => toggle(category)}>
            {selected.includes(category) && <Icon name="check" size={15}/>}
            {categoryNames[category]}
          </button>)}</div>
          <p className="hint">Sem seleção, entram todas as categorias disponíveis.</p>
        </fieldset>}
        <fieldset className="field">
          <legend>Quantidade</legend>
          {token&&<label className="custom-count">Questões (1 a 100)<input type="number" min="1" max="100" required value={count||''} onChange={e=>setCount(Number(e.target.value))}/></label>}
          <div className="chips">{([10, 20] as const).map(value => <label className="radio-chip" key={value}>
            <input type="radio" name="count" checked={count === value} onChange={() => setCount(value)}/>
            <span><Icon name="check" size={15}/>{value} questões</span>
          </label>)}</div>
        </fieldset>
        {!official&&<fieldset className="field">
          <legend>Conteúdo da faixa</legend>
          <div className="chips">{[true, false].map(value => <label className="radio-chip" key={String(value)}>
            <input type="radio" name="scope" checked={cumulative === value} onChange={() => setCumulative(value)}/>
            <span><Icon name="check" size={15}/>{value ? 'Incluir faixas anteriores' : 'Apenas esta faixa'}</span>
          </label>)}</div>
        </fieldset>}
      </div>
      <aside className={'availability' + (short ? ' warning' : '')} aria-label="Resumo da rodada">
        <div aria-live="polite" aria-atomic="true">
          <h2><Icon name={short ? 'alert' : 'book'}/>
            {counting ? 'Consultando questões' : !available ? 'Nenhuma questão disponível' : short ? available + ' de ' + count + ' questões disponíveis' : count + ' questões nesta rodada'}
          </h2>
          <p>{counting?'Aguarde a consulta ao banco oficial.':!available ? 'Selecione outra categoria ou inclua as faixas anteriores.' : short
            ? 'Com esses filtros, a rodada terá ' + plural(available, 'questão', 'questões') + '. Para incluir mais, altere os filtros.'
            : plural(available, 'questão disponível', 'questões disponíveis') + ' para esta seleção.'}</p>
        </div>
        {accountsEnabled&&!token&&<p className="hint">Como visitante, conclua em até uma hora. Apenas o resultado fica salvo neste navegador.</p>}
        {!training && account && config.gradeId !== account.gradeId && <p className="hint">Este simulado entra no histórico como estudo.</p>}
        <button className="button" disabled={!!counting||!available || starting || (!training && checking)} type="submit">
          {counting?'Consultando…':starting ? 'Iniciando…' : short && available ? 'Iniciar com ' + plural(available, 'questão', 'questões') : label}<Icon name="arrow" size={17}/>
        </button>
        {(error || (!training && sessionError)) && <p className="wrong-ink" role="alert">{error || sessionError}</p>}
        {!training && <TextLink to={'/requisitos?faixa=' + (grade.id === whiteBelt.id ? grades[0].id : grade.id)}>Ver requisitos da faixa</TextLink>}
      </aside>
    </form>
  </section>;
}

function QuestionImage({question}: {question: Question}) {
  const [failed, setFailed] = useState(false);
  return <div className="question-image">
    {failed ? <div className="image-error" role="status"><Icon name="image" size={25}/>
      <strong>Imagem indisponível</strong><button className="button secondary" type="button" onClick={() => setFailed(false)}>Tentar novamente</button>
    </div> : <img src={studyAsset(question.imagePath!)} alt="Demonstração de saudação para identificar" onError={() => setFailed(true)}/>}
  </div>;
}

function SavedQuiz(){
  const {id}=useParams();
  const {token,checking}=useAccount();
  const [attempt,set]=useState<Attempt>();
  const [error,fail]=useState('');
  useEffect(()=>{
    if(!token||!id)return;
    let active=true;
    api<Attempt[]>('/attempts/open',token).then(rows=>{
      if(!active)return;
      const row=rows.find(a=>a.id===id);
      if(row)set(row);else fail('Tentativa encerrada. Consulte o histórico.');
    }).catch(e=>{if(active)fail(e.message)});
    return ()=>{active=false};
  },[id,token]);
  if(!token&&!checking)return <Navigate to="/conta"/>;
  if(error)return <section className="wrap page"><p role="alert">{error}</p><Link to="/historico">Histórico</Link></section>;
  if(!attempt||attempt.id!==id||checking)return <section className="wrap page" role="status">Carregando tentativa…</section>;
  return <Quiz key={id} attempt={attempt}/>;
}
function QuizMedia({current, deck, index, mode}: {current: Question; deck: Question[]; index: number; mode: QuizConfig['mode']}) {
  const [maskEnabled, setMaskEnabled] = useState(true);
  const item = questionMedia(current);
  const video = item && studyMedia(item);
  const upcoming = deck.slice(index + 1).find(question => question.mediaId||question.clip);
  const nextItem = upcoming && questionMedia(upcoming);
  const nextVideo = nextItem && studyMedia(nextItem);
  const players = video ? [<VideoPlayer key={current.id} media={video}
    maskEnabled={mode === 'simulado' || maskEnabled}/>] : [];
  // Keep the same keyed player when the next demonstration becomes active.
  if (upcoming && nextVideo?.source === 'local') {
    players.push(<VideoPlayer key={upcoming.id} media={nextVideo} preloadOnly/>);
  }
  return <>
    {players}
    {video && <>
      {mode === 'treino' && item?.mask?.enabled && <label className="mask-option">
        <input type="checkbox" checked={maskEnabled} onChange={event => setMaskEnabled(event.target.checked)}/>
        Ocultar nome da técnica
      </label>}
      {video.source === 'youtube' && <p className="hint">Cobertura experimental quando configurada. Uso local.</p>}
    </>}
  </>;
}

function Quiz({attempt}:{attempt?:Attempt}) {
  const location = useLocation();
  const config = attempt?.config??location.state as QuizConfig | undefined;
  const session = useAccount();
  const navigate = useNavigate();
  const visitor:Attempt|undefined=location.state?.visitor;
  const [deck] = useState(() => attempt?.questions ?? visitor?.questions ?? (config ? prepare(config) : []));
  const reviewed=useRef<Question[]>([]);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState('');
  const saved=attempt?.answers??{};
  const first=deck.findIndex(q=>!saved[q.id]);
  const initial=first<0?Math.max(0,deck.length-1):first;
  const [index, setIndex] = useState(initial);
  const [responses, setResponses] = useState<Response[]>(()=>deck.slice(0,initial).map(q=>({questionId:q.id,selected:saved[q.id],correct:false})));
  const [selection, setSelection] = useState<string | null>(saved[deck[initial]?.id]??null);
  const [correction,showCorrection]=useState<Pick<Question,'answer'|'explanation'|'reference'>>();
  const hidden=(attempt||visitor)&&!correction;
  async function sync(data:object){
    if(!attempt&&!visitor)return true;
    try{
      const saved=await api<{correction?:typeof correction}>(attempt?'/attempts/'+attempt.id:'/practice/'+visitor!.id,session.token,'PATCH',data);
      if(saved.correction)showCorrection(saved.correction);
      setError('');
      return true;
    }catch(e){setError((e as Error).message);return false}
  }
  useEffect(()=>{
    if(!attempt||!session.token)return;
    const timer=setInterval(()=>{if(!document.hidden)void sync({})},30000);
    return ()=>clearInterval(timer);
  },[attempt?.id,session.token]);
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (index > 0) {
      if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
      heading.current?.focus({preventScroll: true});
    }
  }, [index]);
  useEffect(() => {
    if (selection !== null) feedback.current?.focus();
  }, [selection]);

  if (!config || !deck.length) return <Missing title="Nenhum quiz em andamento"/>;
  const grade = virtualGrades.find(item => item.id === config.gradeId)!;
  const current = correction?{...deck[index],...correction}:deck[index];
  const answered = selection !== null;
  const correct = selection === current.answer;
  const last = index === deck.length - 1;

  async function next() {
    if (!config || selection === null || finishing) return;
    if(last&&config.activity&&!await confirmAction('A tentativa será encerrada.','Entregar atividade?'))return;
    const updated = [...responses, {questionId: current.id, selected: selection, correct}];
    if(visitor)reviewed.current[index]=current;
    if (last && attempt) {
      setError('');
      setFinishing(true);
      try {
        const result = await api<GradedResult>('/attempts/' + attempt.id + '/finish', session.token, 'POST',
          {answers: updated.map(({questionId, selected}) => ({questionId, selected}))});
        const profile = await api<Account>('/me', session.token).catch(() => null);
        if (profile) session.setAccount(profile);
        navigate('/resultado/' + result.id, {replace:true});
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setFinishing(false);
      }
    } else if (last) {
      const result = score(config, updated);
      if(visitor){
        const {visitor:_,...clean}=location.state;
        result.config=clean;
        result.deck=reviewed.current;
      }
      saveResult(result);
      navigate('/resultado/' + encodeURIComponent(result.id), {state: result});
    } else {
      setResponses(updated);
      setSelection(null);
      showCorrection(undefined);
      setIndex(position => position + 1);
    }
  }

  const canPause = !config.activity || config.pause;
  const leave = async () => {
    if (finishing) return;
    const message = config.activity
      ? 'As respostas salvas serão mantidas. O prazo da atividade continua correndo.'
      : config.official
        ? 'Você terá até 24 horas desde a primeira interrupção para retomar a rodada.'
        : 'Seu progresso ficará salvo na conta para retomar depois.';
    const title = config.activity ? 'Sair da atividade?' : config.official ? 'Interromper simulado?' : 'Sair do estudo?';
    if (await confirmAction(message, title) && await sync(canPause ? {pause:true} : {})) {
      navigate(config.activity ? '/turmas' : '/conta');
    }
  }

  return <section className={'wrap page quiz-page' + (current.kind === 'text' ? ' text-quiz' : '')}>
    {attempt&&<form id="sair-rodada" className="actions" onSubmit={event => {
      event.preventDefault();
      void leave();
    }}>
      {canPause&&<button className="button secondary" disabled={finishing}>Pausar rodada</button>}
      {attempt.deadline&&<span>Até {new Date(attempt.deadline).toLocaleString('pt-BR')}</span>}
      {error&&<p role="alert">{error}</p>}</form>}
    <div className="quiz-progress">
      <div><GradeMark grade={grade}/><span className="data-label">Questão {index + 1} de {deck.length}</span></div>
      <div className="progress" aria-hidden="true">{deck.map((question, position) =>
        <span className={position <= index ? 'done' : ''} key={question.id}/>)}</div>
    </div>
    <div className="quiz-layout">
      <div className="question">
        <h1 ref={heading} tabIndex={-1}>{current.prompt}</h1>
        <p className="muted">{categoryNames[current.category]} · {current.kind === 'text' ? 'Teoria' : current.kind === 'image' ? 'Imagem' : 'Vídeo'}</p>
        {current.scope === 'supplemental' && <span className="badge complementary">Conteúdo complementar</span>}
        {current.imagePath && <QuestionImage key={current.id} question={current}/>}
        <QuizMedia current={current} deck={deck} index={index} mode={config.mode}/>
      </div>
      <div className="answer-panel">
        <p id="answer-heading">{attempt?.config?.official?'Simulado com pontos':'Estudo sem pontos'} · Escolha uma resposta</p>
        <div className="options" aria-labelledby="answer-heading" role="group">
          {current.options.map((option, position) => {
            const isCorrect = answered && option === current.answer;
            const isWrong = answered && !isCorrect && option === selection;
            const state = hidden?'':isCorrect ? 'correct' : isWrong ? 'wrong' : '';
            return <button type="button" key={option} disabled={answered||finishing} aria-pressed={selection===option} className={'option ' + state} onClick={async() => {
              if(attempt||visitor){
                setFinishing(true);
                const ok=await sync({questionId:current.id,selected:option});
                setFinishing(false);
                if(!ok)return;
              }
              setSelection(option)
            }}>
              <span className="option-letter" aria-hidden="true">{'ABCD'[position]}</span>
              <span className="option-copy">{option}{state && <small>{isCorrect ? 'Correta' : 'Sua resposta'}</small>}</span>
              {state && <Icon name={isCorrect ? 'check' : 'close'}/>}
            </button>;
          })}
        </div>
        {visitor&&error&&<p role="alert">{error}</p>}
        {answered&&hidden&&<button className="button" disabled={finishing} onClick={()=>void next()}>{last?'Entregar':'Próxima questão'}</button>}
        {answered && !hidden && <div className={'feedback ' + (correct ? 'correct' : 'wrong')} tabIndex={-1} ref={feedback} aria-labelledby="feedback-title" role="region">
          <h2 id="feedback-title"><Icon name={correct ? 'check' : 'close'}/>{correct ? 'Resposta correta' : 'Resposta incorreta'}</h2>
          <p>{current.explanation}</p>
          <p className="hint">Fonte · {current.reference}</p>
          <button className="button" onClick={() => void next()} disabled={finishing || Boolean(last && attempt && session.checking)}>
            {finishing ? 'Salvando…' : last ? attempt?'Entregar':'Ver resultado' : 'Próxima questão'}<Icon name="arrow" size={17}/>
          </button>
          {error && <p className="wrong-ink" role="alert">{error}</p>}
        </div>}
      </div>
    </div>
  </section>;
}

function Missing({title}: {title: string}) {
  if(accountsEnabled&&title==='Página não encontrada')return <FlowPage guest back="/" section="ALUNO　 /　 SUPORTE"
    title={title} subtitle="O endereço não existe ou mudou." aside={<><h2>Convites</h2><p>Se recebeu um link de turma, peça ao professor que confirme o código.</p></>}>
    <div className="result-band"><strong>Erro 404</strong>Confira o link que você recebeu.</div>
    <Link className="button" to="/">Ir para o início</Link>
  </FlowPage>
  return <section className="wrap page"><PageIntro title={title}/><ActionLink to="/faixas">Escolher faixa</ActionLink></section>;
}

function ReviewVideo({question}:{question:Question}) {
  const [open,setOpen]=useState(false);
  const item=questionMedia(question);
  if(!item)return null;
  return <details onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Rever demonstração</summary>
    {open&&<VideoPlayer media={studyMedia(item)} maskEnabled={false}/>}
  </details>;
}

function ReviewAnswers({result, graded, errorsOnly}: {result: Result; graded?: GradedResult; errorsOnly: boolean}) {
  const byId = indexQuestions(result.deck ?? questions);
  return <div className="reviews">{result.responses.map((response, index) => {
    const question = byId.get(response.questionId);
    if (!question || (errorsOnly && response.correct)) return null;
    return <article className="review-card" key={response.questionId}>
      <div className="review-meta">
        <span className="data-label">Questão {index + 1} · {categoryNames[question.category]}</span>
        <span className={'badge ' + (response.correct ? 'correct' : 'wrong')}><Icon name={response.correct ? 'check' : 'close'} size={15}/>{response.correct ? 'Acertou' : 'Errou'}</span>
      </div>
      <h2>{question.prompt}</h2>{graded&&<Marks id={graded.id} question={question.id}/>}
      {question.imagePath && <QuestionImage question={question}/>}
      {(question.mediaId||question.clip) && <ReviewVideo question={question}/>}
      <div className="review-answers">
        <p className={response.correct ? 'correct-ink' : 'wrong-ink'}>Sua resposta · {response.selected||'Em branco'}</p>
        {!response.correct && <p className="correct-ink">Resposta correta · {question.answer}</p>}
      </div>
      <p>{question.explanation}</p>
      <p className="hint">{question.reference}</p>
    </article>;
  })}</div>;
}

function ResultPage() {
  const {id} = useParams();
  const location = useLocation();
  const [params] = useSearchParams();
  const session = useAccount();
  const state = location.state as Result | {serverResult: GradedResult; ownerId?: string} | undefined;
  const local = state && 'id' in state && state.id === id ? state : loadResults().find(item => item.id === id);
  const owned = state && 'serverResult' in state && session.account && state.ownerId === session.account.id && state.serverResult.id === id
    ? state.serverResult : undefined;
  const [remote, setRemote] = useState<{id: string; token: string; result?: GradedResult; error?: string}>();
  useEffect(() => {
    if (local || owned || !id || !session.token || session.checking) return;
    let active = true;
    const token = session.token;
    api<GradedResult>('/attempts/' + encodeURIComponent(id), token).then(result => {
      if (active) setRemote({id, token, result});
    }).catch((err: ApiError) => {
      if (active) setRemote({id, token, error: err.message});
    });
    return () => { active = false; };
  }, [id, Boolean(local), owned, session.token, session.checking]);
  const fetched = remote && remote.id === id && remote.token === session.token ? remote : undefined;
  const result = local ?? owned ?? fetched?.result;
  if (!result) {
    if (session.checking || (session.token && !fetched)) return <section className="wrap page"><p role="status">Carregando resultado…</p></section>;
    return <Missing title={fetched?.error ?? 'Resultado não encontrado'}/>;
  }
  const linkState = local ? result : {serverResult: result, ownerId: session.account?.id};
  const graded = local ? undefined : owned ?? fetched?.result;
  const grade = virtualGrades.find(item => item.id === result.config.gradeId);
  const training = result.config.mode === 'treino';
  const title = result.config.activity?'Atividade entregue':training ? 'Resultado do treino' : 'Resultado do simulado';
  const threshold=progression.thresholds.find(v=>v.gradeId===graded?.gradeId);
  const attempt = '/resultado/' + encodeURIComponent(result.id);
  const reviewPath = (filter: 'todas' | 'erros') => attempt + '?revisao=' + filter;
  const filter = params.get('revisao');
  const done = result.correct+result.wrong;
  if(graded?.locked)return <FlowPage title="Atividade entregue" section="ALUNO　 /　 TURMAS" back="/turmas"
    subtitle={result.config.activity+' · '+result.config.group}
    aside={<><h2>Gabarito bloqueado</h2><p>As regras desta atividade definem quando a revisão fica disponível. A nota não altera a sua faixa virtual.</p></>}>
    <div className="result-band"><strong>{Math.round(100*result.correct/done)}%</strong>
      {result.correct} acertos · {result.wrong} erros · {graded.seconds} s
    </div>
    <p className="info-block">A entrega foi registrada. Consulte a nota considerada e as tentativas disponíveis na turma.</p>
    {graded.feedback&&<p>{graded.feedback}</p>}
    <Link className="button" to="/turmas">Minhas turmas</Link>
  </FlowPage>;
  if (filter === 'todas' || filter === 'erros') return <section className="wrap page review-page">
    <TextLink to={attempt} state={linkState} back>Voltar ao resultado</TextLink>
    <PageIntro title="Revise suas respostas">
      {grade && 'Faixa ' + grade.name + ' · '}{training ? 'Treino concluído' : 'Simulado concluído'}
    </PageIntro>
    <nav className="chips" aria-label="Filtro de respostas">
      <Link className="chip" aria-current={filter === 'todas' ? 'page' : undefined} to={reviewPath('todas')} state={linkState}>
        {filter === 'todas' && <Icon name="check" size={15}/>}Todas ({done})
      </Link>
      <Link className="chip" aria-current={filter === 'erros' ? 'page' : undefined} to={reviewPath('erros')} state={linkState}>
        {filter === 'erros' && <Icon name="check" size={15}/>}Erros ({result.wrong})
      </Link>
    </nav>
    {filter === 'erros' && result.wrong === 0 && <p className="empty-note">Você acertou todas as questões desta rodada.</p>}
    <ReviewAnswers result={result} graded={graded} errorsOnly={filter === 'erros'}/>
    <div className="actions"><ActionLink to="/treino">Abrir treino livre</ActionLink>
      <ActionLink className="secondary" to={'/requisitos?faixa=' + (result.config.gradeId === whiteBelt.id ? grades[0].id : result.config.gradeId)}>Ver requisitos da faixa</ActionLink></div>
  </section>;

  const breakdown = categoryBreakdown(result).sort((a, b) => (b.total - b.correct) - (a.total - a.correct));
  return <section className="wrap page result-page">
    <PageIntro title={title}>{grade && 'Faixa ' + grade.name + ' · '}{plural(done, 'questão', 'questões')}</PageIntro>
    {graded?.expired&&<p role="status">Prazo encerrado. As questões em branco contam como erros.</p>}
    {graded?.config.official&&graded.score===0&&result.wrong>0&&<p>Saldo mínimo atingido. A pontuação não fica negativa.</p>}
    {graded?.config.official&&threshold&&graded.score<threshold.minimum&&<p>Faixa protegida. Você mantém a faixa {beltName(graded.gradeId)} a partir de {threshold.keep.toLocaleString('pt-BR')} pontos.</p>}
    <div className="result-layout">
      <div className="score-card">
        <div className="score-line">
          <strong>{done ? Math.round(result.correct / done * 100) : 0}%</strong>
          <div><b>{plural(result.correct, 'acerto', 'acertos')} · {plural(result.wrong, 'erro', 'erros')}</b><span>Aproveitamento no quiz</span></div>
        </div>
        <ActionLink className="highlight" to={reviewPath(result.wrong ? 'erros' : 'todas')} state={linkState}>
          {result.wrong ? 'Revisar ' + plural(result.wrong, 'erro', 'erros') : 'Revisar respostas'}
        </ActionLink>
      </div>
      <div className="category-results">
        <h2>O que revisar</h2>
        <p className="muted">{result.wrong ? 'Comece pela categoria com mais erros.' : 'Você acertou todas as questões desta rodada.'}</p>
        <ul>{breakdown.map(row => {
          const errors = row.total - row.correct;
          return <li key={row.category}><div><strong>{categoryNames[row.category]}</strong><small>{row.correct} de {plural(row.total, 'acerto', 'acertos')}</small></div>
            <span className={'badge ' + (errors ? 'wrong' : 'correct')}>{errors ? plural(errors, 'erro', 'erros') : 'Sem erros'}</span>
          </li>;
        })}</ul>
      </div>
    </div>
    {graded && <p className="account-standing">{graded.expired?"Prazo encerrado. ":""}{graded.seconds!==undefined&&`${graded.seconds} s · `}{graded.feedback}
      <strong>{graded.scoreDelta > 0 ? '+' : ''}{graded.scoreDelta} pontos nesta rodada</strong>
      {' · '}{graded.score} pontos ao concluir · Faixa {beltName(graded.gradeId)}
    </p>}
    <p className="hint">A pontuação indica seu desempenho no quiz.</p>
    <div className="actions">
      {result.wrong > 0 && <ActionLink className="secondary" to={reviewPath('todas')} state={linkState}>Ver todas as respostas</ActionLink>}
      {result.config.activity?<ActionLink className="secondary" to="/turmas">Minhas turmas</ActionLink>:<ActionLink className="secondary" to={sessionPath(result.config)}>{training ? 'Fazer outro treino' : 'Fazer outro simulado'}</ActionLink>}
    </div>
  </section>;
}

function SimulationConfig() {
  const {gradeId} = useParams();
  return <ConfigPage key={gradeId}/>;
}

export default function App() {
  const location=useLocation();
  return <AccountProvider><Layout><Routes>
    <Route path="/" element={accountsEnabled?<Landing/>:<Home/>}/>
    <Route path="/como-funciona" element={<About/>}/>
    <Route path="/faixa-virtual" element={<LevelPage/>}/>
    <Route path="/minha-faixa" element={<MyLevel/>}/>
    <Route path="/professor" element={<TeacherPage mode="home"/>}/>
    <Route path="/professor/simulados" element={<TeacherPage mode="activities"/>}/>
    <Route path="/professor/entregas" element={<TeacherPage mode="results"/>}/>
    <Route path="/professor/:groupId/permissoes/:personId" element={<TeacherPage mode="rights"/>}/>
    <Route path="/professor/:groupId/previa/:activityId" element={<TeacherPage mode="preview"/>}/>
    <Route path="/turmas" element={<ClassPage/>}/>
    <Route path="/gestao/:area?" element={<Management key={location.pathname}/>}/>
    <Route path="/recuperar" element={<Access/>}/>
    <Route path="/faixas" element={<GradeSelection/>}/>
    <Route path="/requisitos" element={<Catalog/>}/>
    <Route path="/simulado/:gradeId" element={<SimulationConfig/>}/>
    <Route path="/treino" element={<ConfigPage training/>}/>
    <Route path="/quiz" element={<Quiz/>}/><Route path="/quiz/:id" element={<SavedQuiz/>}/>
    <Route path="/resultado/:id" element={<ResultPage/>}/>
    <Route path="/conta" element={<AccountPage/>}/>
    <Route path="/historico" element={<AccountListPage key="history"/>}/>
    <Route path="/admin" element={<AccountListPage key="admin" admin/>}/>
    <Route path="/resultados" element={<Navigate to="/faixas" replace/>}/>
    <Route path="*" element={<Missing title="Página não encontrada"/>}/>
  </Routes></Layout></AccountProvider>;
}

