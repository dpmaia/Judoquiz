import {defineConfig} from 'vitest/config';
import {loadEnv,type Plugin} from 'vite';
import react from '@vitejs/plugin-react';
import {localVideos} from './vite.local-videos';
import {grades,requirements} from './src/content';

// Replace the local data module before Vite builds the connected client graph.
// Never serialize the server bank (including its explanations) in that graph.
function curriculumOnly():Plugin {
  return {
    name:'connected-curriculum',
    enforce:'pre',
    resolveId(id){if(id==='./content')return '\0judo-curriculum'},
    load(id){
      if(id==='\0judo-curriculum')return [
        'export const grades='+JSON.stringify(grades),
        'export const requirements='+JSON.stringify(requirements),
        'export const questions=[],techniques=[],media=[]'
      ].join(';\n');
    },
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        let path:string;
        try{path=decodeURIComponent(req.url?.split('?')[0]??'').replaceAll('\\','/')}
        catch{return res.writeHead(400).end()}
        if(/\/(?:server\/|src\/(?:content|playlist|expandedContent|theoryContent)(?:\.|$))/i.test(path))
          return res.writeHead(404).end();
        next();
      });
    }
  };
}
export default defineConfig(({mode})=>{
  const connected=mode!=='test'&&!!loadEnv(mode,process.cwd(),'VITE_').VITE_API_URL;
  return {
    base:mode==='github-pages'?'/Judoquiz/':'/',
    plugins:[react(),localVideos(),connected&&curriculumOnly()],
    test:{environment:'jsdom',globals:true,setupFiles:['./test/setup.ts']}
  };
});
