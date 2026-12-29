'use strict';
// Run through the normal controls; measurements use the game's Web Audio analysers.
const assert=require('node:assert/strict'),{chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {once}=require('node:events'),{serve}=require('../tools/preview.cjs');
(async()=>{
  const url=process.argv.slice(2).find(x=>/^https?:/.test(x)),server=url?null:serve(0);
  if(server)await once(server,'listening');
  let browser;
  try{
    const root=url||'http://127.0.0.1:'+server.address().port+'/';
    browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
    const p=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[],tracks=new Map(),sampled=new Set();
    p.setDefaultTimeout(22000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{
      if(r.status()>=400)errors.push([r.status(),r.url()]);
      if(r.url().endsWith('.mp3'))tracks.set(r.url().split('/').pop(),r.status())
    });
    const click=(op,id)=>p.locator('[data-do="'+op+'"]'+(id===undefined?'':'[data-id="'+id+'"]')).filter({visible:true}).last().click();
    const key=k=>p.keyboard.press(k);
    const snap=()=>p.evaluate(()=>AstraFlight.snapshot());
    const audio=()=>p.evaluate(()=>AstraAudio.status());
    async function check(track){
      await p.waitForFunction(wanted=>{
        const a=AstraAudio.status();
        return a.playing&&a.engine==='buffer'&&a.track===wanted&&a.target===wanted&&a.currentTime>.85&&a.musicRms>.00015
      },track,{timeout:50000});
      const a=await audio();await p.waitForTimeout(170);const b=await audio();
      assert.equal(a.track,track);assert(a.duration>70&&a.duration<105);assert.equal(a.error,'');
      assert.equal(b.track,track);assert(b.currentTime>a.currentTime);assert(b.rms>0&&b.musicRms>0);
      sampled.add(track);
      console.log(track,a.scene,'duration',a.duration.toFixed(2),'position',b.currentTime.toFixed(2),'music RMS',b.musicRms.toFixed(6))
    }
    async function pause(){
      for(let i=0;i<9;i++){
        const f=await snap();
        if(f.screen==='pause')return;
        if(f.screen==='upgrade')await click('choose',f.offer[0]);
        else{assert.equal(f.screen,'battle');await key('p')}
      }
      assert.fail('could not pause')
    }
    await p.goto(root,{timeout:60000});
    assert(!(await audio()).unlocked);
    await click('settings');await click('difficulty','story');await click('density','low');
    await check('beacon');await key('m');await p.waitForTimeout(350);
    assert.equal((await audio()).rms,0);await key('m');await check('beacon');
    await click('back');await click('hangar');await click('weapon',1);await click('back');
    for(const [sector,track] of [[0,'intercept'],[1,'eclipse'],[2,'lance']]){
      await click('sim');await click('simMap');await click('sector',sector);await click('select',sector*6);
      await click('start');await check(track);await pause();
      await p.waitForTimeout(360);const halted=await audio();
      assert(halted.paused);assert.equal(halted.rms,0);
      const t=(await snap()).t;await p.waitForTimeout(160);assert.equal((await snap()).t,t);
      await click('resumeGame');await check(track);await pause();await click('home')
    }
    await click('sim');await click('rule','boss');await click('start');
    if(!(await snap()).assist)await key('t');await key('3');
    const order=['fire','rate','wing','relay','armor','scope','critical','arc'];
    const until=Date.now()+145000;
    while(Date.now()<until&&!sampled.has('leviathan')){
      const f=await snap();
      if(f.audio.scene==='boss'){await check('leviathan');break}
      if(f.screen==='upgrade'){await click('choose',order.find(k=>f.offer.includes(k))||f.offer[0]);continue}
      assert.equal(f.screen,'battle');
      for(const k of ['r','c','e','q'])await key(k);
      await p.waitForTimeout(275)
    }
    assert.equal(sampled.size,5);assert.equal(tracks.size,5);
    for(const status of tracks.values())assert.equal(status,200);
    assert.deepEqual(errors,[]);console.log('PASS',root,(await snap()).version,Array.from(tracks))
  }finally{await browser?.close();server?.close();server?.closeAllConnections()}
})().catch(e=>{console.error(e);process.exitCode=1});
