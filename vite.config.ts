import {defineConfig} from 'vitest/config';
import {loadEnv,type Plugin} from 'vite';
import react from '@vitejs/plugin-react';
import {localVideos} from './vite.local-videos';
import {grades,requirements} from './src/content';
import {manifest,pagesBase,releaseAssets,releaseMode,verifyConnectedGraph} from './scripts/release-policy';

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
export default defineConfig(({mode,command})=>{
  const root=process.cwd();
  const api=mode==='test'?undefined:loadEnv(mode,root,'VITE_').VITE_API_URL;
  const release=releaseMode(mode,command,process.env.JUDOQUIZ_RELEASE_MODE,api);
  const connected=mode!=='test'&&!!api;
  const assets=release?manifest(root).approved:undefined;
  return {
    base:pagesBase(mode,process.env.JUDOQUIZ_PAGES_BASE),
    publicDir:release?false:'public',
    define:{__RELEASE_BUILD__:JSON.stringify(!!release)},
    plugins:[react(),localVideos(assets?.map(item=>item.path)),connected&&curriculumOnly(),
      command==='build'&&connected&&verifyConnectedGraph(),release&&releaseAssets(root,assets!,api)],
    test:{environment:'jsdom',globals:true,setupFiles:['./test/setup.ts']}
  };
});
