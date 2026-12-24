import {createHash} from 'node:crypto';
import {readFileSync, readdirSync, statSync,lstatSync} from 'node:fs';
import {join, resolve} from 'node:path';
import type {Plugin} from 'vite';

type ApprovedAsset = {path:string;sha256:string;authorization:string};
type ReleaseManifest = {readyForDistribution:boolean;decision:string;approved:ApprovedAsset[];excluded:{path:string;reason:string}[];pending:string[]};

export function pagesBase(mode:string,selected:string|undefined){
  if(mode!=='github-pages')return '/';
  if(selected===undefined||selected==='')return '/Judoquiz/';
  if(selected!=='/'&&selected!=='/Judoquiz/')throw Error('Caminho base do GitHub Pages inválido.');
  return selected;
}

export function releaseMode(mode:string, command:string, selected:string|undefined, api:string|undefined){
  if(command!=='build'||mode==='test')return undefined;
  if(mode!=='github-pages'&&selected===undefined){
    if(!api)return undefined;
    if(URL.canParse(api)&&['localhost','127.0.0.1','[::1]'].includes(new URL(api).hostname))return undefined;
  }
  if(selected!=='connected'&&selected!=='independent')throw Error('Defina JUDOQUIZ_RELEASE_MODE como connected ou independent.');
  if(selected==='connected'){
    if(!api||!URL.canParse(api))throw Error('Informe uma origem HTTPS válida em VITE_API_URL.');
    const url=new URL(api);
    if(url.protocol!=='https:'||url.origin!==api)throw Error('VITE_API_URL deve ser uma origem HTTPS, sem caminho, credenciais ou parâmetros.');
  }else if(api)throw Error('O release independente exige VITE_API_URL vazia.');
  return selected;
}

function safePath(path:string){
  return typeof path==='string'&&/^(?:dojo|fonts|videos|visual-refs)\/[A-Za-z0-9_.-]+$/.test(path)&&!path.includes('..');
}

export function manifest(root=process.cwd()):ReleaseManifest{
  const data=JSON.parse(readFileSync(resolve(root,'release-assets.json'),'utf8')) as ReleaseManifest;
  if(typeof data.readyForDistribution!=='boolean'||typeof data.decision!=='string'||!Array.isArray(data.approved)||!Array.isArray(data.excluded)||!Array.isArray(data.pending))throw Error('Manifesto de distribuição inválido.');
  const paths=[...data.approved.map(a=>a.path),...data.excluded.map(a=>a.path),...data.pending];
  if(!paths.every(safePath)||new Set(paths).size!==paths.length)throw Error('Caminho inválido ou duplicado no manifesto.');
  for(const item of data.approved){
    if(!/^[a-f0-9]{64}$/.test(item.sha256)||typeof item.authorization!=='string'||!item.authorization.trim())throw Error('Cada aprovação exige hash e referência de autorização.');
  }
  if(data.excluded.some(item=>typeof item.reason!=='string'||!item.reason.trim()))throw Error('Cada exclusão exige justificativa.');
  return data;
}

export function approvedSource(root:string,item:ApprovedAsset){
  const path=resolve(root,'public',item.path);
  if(!safePath(item.path)||lstatSync(resolve(root,'public')).isSymbolicLink()||
    lstatSync(resolve(root,'public',item.path.split('/')[0])).isSymbolicLink()||!lstatSync(path).isFile())throw Error('Asset aprovado deve ser arquivo regular: '+item.path);
  const source=readFileSync(path);
  if(createHash('sha256').update(source).digest('hex')!==item.sha256)throw Error('Arquivo alterado após aprovação: '+item.path);
  return source;
}

export function releaseAssets(root:string,items:ApprovedAsset[],api:string|undefined):Plugin{
  const paths=new Set(items.map(item=>item.path));
  let base='/';
  return {name:'release-approved-assets',enforce:'pre',
    configResolved(config){base=config.base;},
    transform(code,id){
      if(base==='/'||!/\.css(?:\?.*)?$/.test(id))return;
      // Approved public files are emitted explicitly, outside Vite's publicDir.
      return code.replace(/url\(\s*(['"]?)\/([^'"\s)]+)\1\s*\)/g,(match,quote:string,path:string)=>
        paths.has(path)?`url(${quote}${base}${path}${quote})`:match);
    },
    generateBundle(){
      for(const item of items)this.emitFile({type:'asset',fileName:item.path,source:approvedSource(root,item)});
    },
    transformIndexHtml(){
      const connect=api?' '+api:'';
      return [{tag:'meta',injectTo:'head-prepend',attrs:{'http-equiv':'Content-Security-Policy',content:
        `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:${connect}; font-src 'self'; media-src 'self'; connect-src 'self'${connect}; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`}}];
    }
  };
}

export const bankModule=(id:string)=>/\/(content|expandedContent|theoryContent|playlist)\.(ts|json)$/.test(id.replaceAll('\\','/'));

export function verifyConnectedGraph():Plugin{
  return {name:'verify-connected-graph',generateBundle(_options,bundle){
    for(const chunk of Object.values(bundle))if(chunk.type==='chunk'&&Object.keys(chunk.modules).some(bankModule))throw Error('Banco local no pacote conectado.');
  }};
}

export function verifyArtifact(root:string,dist:string,connected:boolean,explanations:readonly string[],requireReady=false){
  const data=manifest(root);
  if(requireReady){
    if(!data.readyForDistribution||!data.decision.trim()||data.pending.length)throw Error('Distribuição ainda não aprovada.');
    const inventory=new Set([...data.approved,...data.excluded].map(item=>item.path));
    function checkPublic(dir:string,prefix=''){
      for(const entry of readdirSync(dir,{withFileTypes:true})){
        const file=prefix+entry.name;
        if(entry.isDirectory())checkPublic(join(dir,entry.name),file+'/');
        else if(!entry.isFile()||!inventory.delete(file))throw Error('Asset não inventariado: '+file);
      }
    }
    checkPublic(join(root,'public'));
    if(inventory.size)throw Error('Inventário de mídia desatualizado.');
  }
  const approved=new Map(data.approved.map(item=>[item.path,item]));
  function visit(dir:string,prefix=''){
    for(const entry of readdirSync(dir,{withFileTypes:true})){
      const path=prefix+entry.name;
      const file=join(dir,entry.name);
      if(entry.isDirectory()){visit(file,path+'/');continue;}
      if(!entry.isFile()||path.endsWith('.map'))throw Error('Arquivo inesperado no artefato: '+path);
      const item=approved.get(path);
      if(item){
        if(!readFileSync(file).equals(approvedSource(root,item)))throw Error('Asset distribuído diverge do manifesto: '+path);
        approved.delete(path);continue;
      }
      if(path!=='index.html'&&!/^assets\/[A-Za-z0-9_.-]+\.(js|css)$/.test(path))throw Error('Arquivo sem aprovação no artefato: '+path);
      if(connected&&path.endsWith('.js')){
        const code=readFileSync(file,'utf8');
        if(explanations.some(explanation=>code.includes(explanation)))throw Error('Explicação do banco local no artefato conectado.');
      }
    }
  }
  if(!statSync(join(dist,'index.html')).isFile())throw Error('Artefato sem index.html.');
  visit(dist);
  if(approved.size)throw Error('Assets aprovados ausentes do artefato.');
}
