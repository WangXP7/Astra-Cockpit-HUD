'use strict';
// Playwright + Chromium. --baseline compares with the local v2.7.0 tag, without fetching.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {execFileSync}=require('node:child_process');
const {once}=require('node:events'),assert=require('node:assert/strict');
const {serve}=require('../tools/preview.cjs');
const path=require('node:path');
const tags=process.argv.includes('--baseline')?['v2.7.0','worktree']:['worktree'];
const rate=Number(process.argv.find(a=>a.startsWith('--rate='))?.slice(7)||4);
const runs=Number(process.argv.find(a=>a.startsWith('--runs='))?.slice(7)||1);
assert(rate>=1&&rate<=10&&runs>=1&&runs<=5);
const testFiles=['flight/core.js','flight/save.js','flight/ui.js','flight/pilot.js','flight/hulls.js','flight/render.js','flight/ui.css','index.html'];
const historical=new Map();
if(tags.length>1)for(const name of testFiles)historical.set(name,execFileSync('git',['--no-lazy-fetch','show',tags[0]+':'+name],{cwd:path.resolve(__dirname,'..')}));
(async()=>{
  let browser;
  const server=serve(0);await once(server,'listening');
  const root='http://127.0.0.1:'+server.address().port+'/';
  const results=[];
  try{
    browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
    for(let run=0;run<runs;run++)for(const tag of (run%2?[...tags].reverse():tags)){
      const p=await browser.newPage({viewport:{width:1600,height:900}});
      const faults=[];p.on('pageerror',e=>faults.push(e.message));
      p.on('response',r=>{if(r.status()>=400)faults.push(r.url())});
      if(tag!=='worktree')await p.route(root+'**',route=>{
        const name=new URL(route.request().url()).pathname.substring(1)||'index.html';
        if(!historical.has(name))return route.continue();
        const type=name.endsWith('js')?'text/javascript':name.endsWith('css')?'text/css':'text/html';
        return route.fulfill({body:historical.get(name),contentType:type+'; charset=utf-8'})
      });
      const cdp=await p.context().newCDPSession(p);
      const click=(k,v='')=>p.locator('[data-do="'+k+'"]'+(v!==''?'[data-id="'+v+'"]':'')).filter({visible:true}).last().click();
      const snap=()=>p.evaluate(()=>AstraFlight.snapshot());
      await p.goto(root);await click('sim');await click('simMap');await click('sector',10);
      await click('select',61);await click('difficulty','ace');
      await p.waitForTimeout(500);
      await cdp.send('Emulation.setCPUThrottlingRate',{rate});
      await click('start');await p.keyboard.press('t');
      // Measure frame intervals only during combat. Avoid copying a complete game + audio snapshot at each frame.
      await p.evaluate(()=>{
        const layer=document.getElementById('layer');
        const start=performance.now();
        const frames=window.intervals=[];
        let before=0;
        const frame=t=>{
          if(layer.hidden&&t-start>=3000){if(before)frames.push(t-before);before=t}
          else before=0;
          requestAnimationFrame(frame)
        };
        requestAnimationFrame(frame)
      });
      let limit=Date.now()+45000,casts=0,peak=0,f;
      while(Date.now()<limit){
        f=await snap();
        if(f.screen==='upgrade'){await click('choose',f.offer[0]);continue}
        if(f.screen!=='battle'||f.t>=13)break;
        peak=Math.max(peak,f.foes+f.ammo);
        if(casts*10<=f.t){await p.keyboard.press('e');casts++}
        await p.waitForTimeout(190)
      }
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
      const summary=await p.evaluate(()=>{
        const a=intervals.sort((x,y)=>x-y);
        return {frames:a.length,ms:[.5,.9,.95,.99].map(x=>+(a[Math.floor(x*a.length)]||0).toFixed(2)),
          over40:Math.round(a.filter(n=>n>40).length*100/a.length),width:document.getElementById('view').width}
      });
      if(process.argv.includes('--capture')&&tag==='worktree')await p.screenshot({path:path.resolve(__dirname,'../docs/evidence/09-economy.jpg'),type:'jpeg',quality:91});
      const result={tag,run:run+1,rate,peak,t:+f.t.toFixed(1),slow:f.slow,...summary};
      results.push(result);console.log(JSON.stringify(result));
      assert.equal(f.id,61);assert(f.t>9);assert(summary.frames>20);assert.deepEqual(faults,[]);
      await p.close()
    }
    for(const tag of tags){
      const set=results.filter(r=>r.tag===tag);
      const mean=fn=>+(set.reduce((a,r)=>a+fn(r),0)/set.length).toFixed(1);
      console.log('Mean',tag,'median ms',mean(x=>x.ms[0]),'p95 ms',mean(x=>x.ms[2]),'frames >40ms %',mean(x=>x.over40))
    }
  }finally{await browser?.close();server.close();server.closeAllConnections()}
})().catch(e=>{console.error(e);process.exitCode=1});
