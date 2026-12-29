'use strict';
const path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const url='http://127.0.0.1:4187/';
async function check(){
  try{
    const response=await fetch(url+'__astra_health',{signal:AbortSignal.timeout(900)});
    const {app,root:folder}=await response.json();
    return app==='ASTRA-flight'&&root===folder
  }catch{return false}
}
(async()=>{
  if(await check())return;
  const child=spawn(process.execPath,[path.join(__dirname,'preview.cjs')],{windowsHide:true,detached:true,cwd:root,stdio:'ignore'});
  child.unref();
  for(let i=0;i<25;i++){
    await new Promise(resolve=>setTimeout(resolve,140));
    if(await check())return;
    if(child.exitCode!==null)break
  }
  process.exitCode=1
})();
