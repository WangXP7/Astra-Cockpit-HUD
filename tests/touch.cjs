'use strict';
// Real Chromium touch input, in an isolated profile. No manipulation of app state.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {once}=require('node:events'),assert=require('node:assert/strict');
const {serve}=require('../tools/preview.cjs');
(async()=>{
  const url=process.argv.slice(2).find(x=>/^https?:/.test(x)),server=url?null:serve(0);
  if(server)await once(server,'listening');
  let browser;
  try{
    const root=url||'http://127.0.0.1:'+server.address().port+'/';
    browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
    const ctx=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:2});
    const p=await ctx.newPage(),touch=await ctx.newCDPSession(p);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])});
    p.setDefaultTimeout(14000);
    const tap=op=>p.locator('[data-do="'+op+'"]').filter({visible:true}).last().tap();
    const snap=()=>p.evaluate(()=>AstraFlight.snapshot());
    const xy=async (selector,id)=>{
      const b=await p.locator(selector).boundingBox();
      return {x:Math.floor(b.x+b.width/2),y:Math.floor(b.y+b.height/2),id}
    };
    const gesture=(type,pts=[])=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
    await p.goto(root,{timeout:60000});
    await tap('play');await tap('start');
    await p.waitForFunction(()=>AstraFlight.snapshot().portrait);
    const first=await snap(),start=await xy('#view',1),right={...start,x:start.x+63},skill=await xy('#sk-scan',2);
    await gesture('touchStart',[start]);await gesture('touchMove',[right]);
    await p.waitForFunction(y=>AstraFlight.snapshot().y<y-15,first.y);
    assert(await p.locator('#joy').isVisible());
    await gesture('touchStart',[right,skill]);await gesture('touchMove',[{...right,x:right.x+1},skill]);
    await gesture('touchEnd');
    const moved=await snap();assert.equal(moved.stats.casts.scan,1);
    assert(moved.y<first.y-15);assert.equal(moved.x,first.x);
    assert(!(await p.locator('#joy').isVisible()));
    await tap('pause');const paused=await snap();
    await p.setViewportSize({width:844,height:390});
    await p.waitForFunction(()=>!AstraFlight.snapshot().portrait);
    assert.equal((await snap()).t,paused.t);
    await tap('resumeGame');
    const a=await xy('#view',3),left={...a,x:a.x-58},dash=await xy('#sk-dash',4);
    await gesture('touchStart',[a]);await gesture('touchMove',[left]);
    await p.waitForFunction(x=>AstraFlight.snapshot().x<x-12,paused.x);
    await gesture('touchStart',[left,dash]);await gesture('touchCancel');
    const final=await snap();assert.equal(final.stats.casts.dash,1);assert(final.x<paused.x-100);
    assert(!(await p.locator('#joy').isVisible()));await tap('pause');
    await tap('home');await p.reload({timeout:60000});await tap('play');
    const resumed=await snap();
    assert.equal(resumed.stats.casts.scan,1);assert.equal(resumed.stats.casts.dash,1);
    assert.deepEqual(errors,[]);
    console.log('PASS simultaneous stick and skill, rotation, cancel, resume',root,resumed.version,
      {vertical:[first.y,moved.y],horizontal:[paused.x,final.x],casts:resumed.stats.casts})
  }finally{await browser?.close();server?.close();server?.closeAllConnections()}
})().catch(e=>{console.error(e);process.exitCode=1});
