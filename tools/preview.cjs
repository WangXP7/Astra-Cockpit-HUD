// Local-only preview. No file writes, no directory listings or third-party packages.
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),id='YiQi-flight';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.jpg':'image/jpeg'};
function serve(port=4187){
  const server=http.createServer((req,res)=>{
    if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
    const uri=req.url.split('?')[0];
    if(uri==='/__yiqi_health')return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({app:id,pid:process.pid,root}));
    const name=uri==='/'?'/index.html':uri==='/classic/'?'/classic/index.html':uri;
    if(!/^\/(?:index\.html|(?:classic|flight|assets)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[a-z0-9]+)$/.test(name))return res.writeHead(404).end();
    const type=mime[path.extname(name)],file=path.resolve(root,'.'+name);
    if(!type||!file.startsWith(root+path.sep))return res.writeHead(404).end();
    fs.stat(file,(err,st)=>{
      if(err||!st.isFile())return res.writeHead(404).end();
      let start=0,end=st.size-1,status=200;
      const headers={'Content-Type':type,'Cache-Control':'no-store','Accept-Ranges':'bytes'};
      if(req.headers.range){
        const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
        if(!m||+m[1]>=st.size||m[2]&&+m[2]<+m[1])return res.writeHead(416,{'Content-Range':'bytes */'+st.size}).end();
        start=+m[1];if(m[2])end=Math.min(end,+m[2]);
        status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+st.size
      }
      res.writeHead(status,{...headers,'Content-Length':end-start+1});
      if(req.method==='HEAD')return res.end();
      const stream=fs.createReadStream(file,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res)
    });
  });
  return server.listen(port,'127.0.0.1');
}
module.exports={serve};
if(require.main===module){
  const url='http://127.0.0.1:4187/';
  const server=serve();
  server.once('listening',()=>console.log('YiQi ready. Open '+url+'  Press Ctrl+C to stop.'));
  server.on('error',async err=>{
    if(err.code==='EADDRINUSE'){
      try{
        const check=await fetch(url+'__yiqi_health',{signal:AbortSignal.timeout(1500)});
        const info=await check.json();
        if(info.app===id&&info.root===root){console.log('Already running on '+url);return}
      }catch{}
    }
    console.error('Could not start local service. Open index.html for offline play.');process.exitCode=1
  });
}
