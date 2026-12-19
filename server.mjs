import http from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
const root=process.cwd();
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.gcode':'text/plain; charset=utf-8','.svg':'image/svg+xml'};
const port=Number(process.env.PORT||5173);
http.createServer((req,res)=>{
  try{
    const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));
    if(!path.startsWith(root+'/')||!types[extname(path)]||!statSync(path).isFile())throw Error();
    res.writeHead(200,{'Content-Type':types[extname(path)],'X-Content-Type-Options':'nosniff'});createReadStream(path).pipe(res);
  }catch{res.writeHead(404);res.end('No encontrado');}
}).listen(port,'0.0.0.0',()=>console.log('PrintCost MX: http://localhost:'+port));
