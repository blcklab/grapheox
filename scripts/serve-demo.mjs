import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const types={'.js':'text/javascript','.html':'text/html','.svg':'image/svg+xml','.css':'text/css'};
const port=Number(process.env.PORT||4173);
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url??'/',`http://localhost:${port}`);
    const target=resolve(root,decodeURIComponent(url.pathname==='/'?'/examples/showcase/index.html':url.pathname).slice(1));
    if(target!==root&&!target.startsWith(root+sep))throw Object.assign(new Error('Forbidden'),{status:403});
    if(!(await stat(target)).isFile())throw Object.assign(new Error('Not found'),{status:404});
    const content=await readFile(target);
    res.writeHead(200,{'Content-Type':types[extname(target)]||'application/octet-stream','Cache-Control':'no-store'});res.end(content);
  }catch(error){res.writeHead(error.status||500);res.end('Not found');}
});
server.listen(port,()=>console.log(`Grapheox demo: http://localhost:${port}`));
