import {Link, Navigate} from 'react-router-dom';
import type {ReactNode} from 'react';
import {useAccount} from './accountApi';

type FlowProps = {
  title:string;
  section:string;
  back?:string;
  subtitle?:string;
  aside:ReactNode;
  children:ReactNode;
  guest?:boolean;
};

export function FlowPage({title,section,back='/conta',subtitle,aside,children,guest}:FlowProps){
  const {account,checking,error,retry}=useAccount();
  if(!guest){
    if(error)return <section className="wrap page"><p role="alert">{error}</p><button className="button" onClick={retry}>Tentar novamente</button></section>;
    if(checking)return <section className="wrap page" role="status">Carregando…</section>;
    if(!account)return <Navigate to="/conta" replace/>;
  }
  return <section className="wrap page portal flow-page">
    {back&&<Link className="flow-back" to={back}>‹　Voltar</Link>}
    <div className="columns group-view">
      <section>
        <div className="eyebrow">{section}</div>
        <h1 tabIndex={-1}>{title}</h1>
        {subtitle&&<p className="lead">{subtitle}</p>}
        {children}
      </section>
      <aside><small>{section.split('　')[0]}　 /　 JUDOQUIZ</small>{aside}</aside>
    </div>
  </section>;
}

export function RowLink({to,title,hint,image}:{to:string;title:string;hint?:string;image?:string}){
  return <Link className="row-link" aria-label={title} to={to}>
    {image&&<img className="class-photo" src={image} alt=""/>}
    <span className={image?'class-summary-name':undefined}>{title}{hint&&<small>{hint}</small>}</span><span aria-hidden="true">→</span>
  </Link>;
}
