import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const dir='output/playwright/v1/';
const frames=JSON.parse(readFileSync('test/figma-v1.json','utf8'));
const matrix=readFileSync('COBERTURA-V1.md','utf8').split('## Inventário por par')[1];
const table=matrix.split(/\r?\n/).filter(l=>/^\|[A-Z]{2,3}\d{2}\|/.test(l)).map(l=>l.split('|').slice(1,-1));
assert.equal(table.length,202);
assert.equal(new Set(table.flatMap(r=>r.slice(2,4))).size,404);
const files=readdirSync(dir).filter(f=>f.endsWith('.png'));
const used=new Set();
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const preview=f=>'<a class="img" href="'+f+'"><img loading="lazy" src="'+f+'" alt="'+f+'"></a>';
let total=0,both=0;
const items=table.map(row=>{
  assert.equal(row.length,12);
  const [code,title,d,m,type,,flow,route]=row;
  const pair=frames[code];
  assert.deepEqual(pair.map(v=>v[0]),[d,m]);
  const captures=[...row[11].matchAll(/\[([DC])\]\(output\/playwright\/v1\/([\w-]+\.png)\)/g)];
  if(captures.length)total++;
  if(captures.length===2)both++;
  const cards=pair.map(([id,w,h,sizes,actions],i)=>{
    const link='https://www.figma.com/design/J82GabYdCCqOYJvAIneZUy/JudoQuiz?node-id='+id.replace(':','-');
    const name=captures.find(c=>c[1]===(i?'C':'D'))?.[2];
    let detail='Sem captura específica';
    if(name){
      assert.ok(files.includes(name),name);
      const bytes=readFileSync(dir+name);
      const actual=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
      assert.equal(actual,w,name);
      used.add(name);
      detail='Captura '+actual+' × '+height;
    }
    return '<section><a href="'+link+'" target="_blank" rel="noopener">Figma '+id+' · '+w+' × '+Math.round(h)+' ↗</a><p>Texto em px · '+sizes.join(', ')+'<br>'+actions+' elementos interativos<br>'+detail+'</p>'+(name?preview(name):'')+'</section>';
  }).join('');
  return '<details data-state="'+captures.length+'"><summary><strong>'+code+'</strong> '+escape(title)+' <small>'+flow+' · '+(captures.length===2?'Dois formatos':captures.length?'Um formato':'Estrutura')+'</small></summary><p>'+type+' · '+escape(route)+'</p><div>'+cards+'</div></details>';
});
const extra=files.filter(f=>!used.has(f)).map(f=>'<a href="'+f+'">'+f+'</a>').join(' · ');
writeFileSync(dir+'index.html',`<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Judô Quiz · Conferência visual</title>
<style>
body{font:16px/1.55 system-ui;color:#132339;background:#fbf8f0;margin:0 auto;max-width:1120px;padding:24px}
h1{font:700 clamp(32px,5vw,46px)/1.2 Georgia;margin:16px 0}strong,a{color:#9b301e}strong{display:inline-block;min-width:86px}
summary{cursor:pointer;padding:14px 0;font-weight:600}details{border-top:1px solid #d8d2c6}
small{float:right;font-weight:400;color:#565952}div{display:grid;grid-template-columns:2fr 1fr;gap:24px}
img{max-width:100%;border:1px solid #d8d2c6}select,input{box-sizing:border-box;padding:12px;color:inherit;border:1px solid #8e8779;border-radius:6px;background:white;font:inherit;max-width:100%;margin:0 6px 12px 0}
@media(max-width:650px){div{display:block}small{display:block;float:none}section{margin-block:20px}}
</style><header>JUDOQUIZ　 /　 REVISÃO DA V1</header><h1>Conferência visual</h1>
<p>202 pares com estrutura conferida · ${total} com evidência no Chrome · ${both} nos dois formatos · ${files.length} capturas no total.</p>
<p>Abra uma linha para consultar a referência no Figma e a captura local, quando disponível. Os dados do navegador são sintéticos. O tamanho da imagem pode incluir a rolagem da página. A conferência estrutural não mede semelhança de pixels.</p>
<input id="busca" type="search" placeholder="Buscar tela ou fluxo" aria-label="Buscar tela ou fluxo">
<select id="filtro" aria-label="Evidências"><option value="">Todos os pares</option><option value="2">Dois formatos</option><option value="1">Um formato</option><option value="0">Apenas estrutura</option></select>
<main>${items.join('\n')}</main><h2>Verificações adicionais</h2><p>${extra}</p>
<script>
const search=document.querySelector('#busca'),filter=document.querySelector('#filtro');
function update(){for(const el of document.querySelectorAll('details'))el.hidden=(filter.value&&el.dataset.state!==filter.value)||!el.querySelector('summary').textContent.toLowerCase().includes(search.value.toLowerCase())}
search.oninput=filter.onchange=update;
</script></html>`);
console.log({pairs:table.length,frames:404,captured:total,both,screenshots:files.length});
