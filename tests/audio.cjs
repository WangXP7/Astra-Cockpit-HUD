'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {serve}=require('../tools/preview.cjs');
const {once}=require('node:events');
(async()=>{
  let browser;
  const server=serve(0);await once(server,'listening');
  try{
    browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
    const p=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[],requests={};p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(r.url().endsWith('.mp3'))requests[r.url().split('/').at(-1)]=(requests[r.url().split('/').at(-1)]||0)+1});
    const press=(k,i='')=>p.locator('[data-do="'+k+'"]'+(i!==''?'[data-id="'+i+'"]':'')).filter({visible:true}).last().click();
    const status=()=>p.evaluate(()=>YiQiAudio.status());
    const snap=()=>p.evaluate(()=>YiQiFlight.snapshot());
    const sound=()=>p.waitForFunction(()=>YiQiAudio.status().playing&&YiQiAudio.status().musicRms>.0001);
    await p.goto('http://127.0.0.1:'+server.address().port+'/');
    await press('map');await press('sector',10);await press('sim');await press('simMap');
    await p.keyboard.press('Escape');await p.keyboard.press('Escape');
    assert.equal(await p.locator('#panel h2').innerText(),'战役星图');
    assert.equal(await p.locator('.missions .active').getAttribute('data-id'),'60');
    assert(await p.locator('[data-do="select"]').first().isDisabled());
    await press('galaxy');
    assert.equal(await p.locator('.sectors .active').getAttribute('data-id'),'10');
    await p.keyboard.press('Escape');await press('settings');await sound();
    for(const [key,x] of [['music',.21],['fx',.35]]){
      const r=await p.locator('#panel input[data-setting="'+key+'"]').boundingBox();
      await p.mouse.click(r.x+r.width*x,r.y+r.height*.5);
      const val=(await status())[key];assert(Math.abs(val-x)<.04)
    }
    await p.keyboard.press('Escape');await press('play');await p.waitForTimeout(600);
    const begin=Date.now();await press('start');await sound();const initial=await status();
    await p.keyboard.press('r');await p.waitForTimeout(100);const hit=await status();
    console.log('music / fx / elapsed ms',initial.musicRms,hit.fxRms,Date.now()-begin);
    assert(hit.fxRms>0);
    await p.keyboard.press('p');await p.waitForTimeout(330);
    const stopped=await status();assert(stopped.paused);assert.equal(stopped.rms,0);
    const t=(await snap()).t;
    await p.waitForTimeout(200);assert.equal(t,(await snap()).t);
    await press('resumeGame');await sound();await p.keyboard.press('m');await p.waitForTimeout(300);
    const off=await status();assert.equal(off.rms,0);assert(off.mute);
    await p.keyboard.press('m');await sound();
    await p.waitForFunction(()=>YiQiFlight.snapshot().screen==='upgrade');
    await p.waitForTimeout(320);await p.keyboard.press('1');
    await p.keyboard.press('p');await press('home');await sound();
    console.log('cold/warm requests',requests, 'return',(await status()).track);
    assert.equal(requests['intercept.mp3'],1);
    assert.equal(requests['beacon.mp3'],1);assert.deepEqual(errors,[]);
  }finally{await browser?.close();server.close();server.closeAllConnections()}
})().catch(err=>{console.error(err);process.exitCode=1})
