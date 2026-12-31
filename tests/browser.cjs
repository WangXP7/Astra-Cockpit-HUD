'use strict';
// Run in an environment with Playwright. Use node tests/browser.cjs URL for the public site.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {once}=require('node:events');
const {serve}=require('../tools/preview.cjs');
async function check(){
  const url=process.argv[2];
  const server=url?null:serve(0);
  if(server)await once(server,'listening');
  const origin=url||'http://127.0.0.1:'+server.address().port+'/';
  let browser;
  try{
    browser=await chromium.launch({channel:process.env.CHANNEL||'msedge',args:['--disable-background-timer-throttling']});
    const faults=[],consoleLog=[];
    const p=await browser.newPage({viewport:{width:1366,height:768}});
    const click=(a,id='')=>p.locator('[data-do="'+a+'"]'+(id!==''?'[data-id="'+id+'"]':'')).filter({visible:true}).first().click();
    const info=()=>p.evaluate(()=>YiQiFlight.snapshot());
    p.setDefaultTimeout(16000);
    p.on('pageerror',e=>{faults.push(e.message);console.error(e.message)});
    p.on('response',r=>{if(r.status()>=400)faults.push([r.url(),r.status()])});
    p.on('console',m=>{if(m.type()==='error')consoleLog.push(m.text())});
    await p.goto(origin,{waitUntil:'load',timeout:55000});
    await p.waitForFunction(()=>window.YiQiFlight&&YiQiFlight.snapshot().screen==='home');
    const ver=(await info()).version;
    console.log(origin,ver);
    if(process.argv[3])assert.equal(ver,'V'+process.argv[3]);
    const resources=await p.evaluate(async()=>{
      const req=[...document.querySelectorAll('script[src],link[rel=stylesheet]')];
      const files=await Promise.all(['deep-space.png','ember.png','ice.png','rift.png','keyart.png','command-hangar.webp','orbital-dock.webp','stellar-cloud.webp','anomalies.webp','worlds.webp'].map(async key=>{
        const img=new Image();img.src='assets/'+key;await img.decode();return img.naturalWidth;
      }));
      return {scripts:req.length,files}
    });
    assert(resources.files.every(n=>n>1000));
    await click('play');await click('start');await p.keyboard.down('d');
    await p.waitForTimeout(220);await p.keyboard.up('d');await p.keyboard.press('r');
    const s=await info();assert(s.x>600);assert(s.stats.casts.scan===1);
    await p.waitForFunction(()=>YiQiAudio.status().playing&&YiQiAudio.status().musicRms>0.0002,null,{timeout:50000}).catch(async err=>{
      console.error((await info()).audio,faults,consoleLog);throw err
    });
    const audio=(await info()).audio;
    await p.keyboard.press('m');await p.waitForTimeout(190);
    assert((await info()).audio.mute);
    await p.keyboard.press('m');
    await p.waitForFunction(()=>['upgrade','battle'].includes(YiQiFlight.snapshot().screen));
    const choose=async()=>{await p.waitForTimeout(285);await p.keyboard.press('1')};
    if((await info()).screen==='upgrade')await choose();
    await p.keyboard.press('p');
    if((await info()).screen==='upgrade'){await choose();await p.keyboard.press('p')}
    const before=await info();
    assert.equal(before.screen,'pause');
    await p.waitForTimeout(245);assert.equal((await info()).t,before.t);
    await p.reload({waitUntil:'load',timeout:55000});await click('play');
    let restored=await info();assert(restored.stats.casts.scan>0&&restored.t>=before.t-.05);
    if(restored.level===1)await p.waitForFunction(()=>YiQiFlight.snapshot().screen==='upgrade');
    if((await info()).screen==='upgrade'){
      const offer=(await info()).offer;
      await click('home');await click('play');const restoredDraft=await info();
      assert.equal(restoredDraft.screen,'upgrade');assert.deepEqual(restoredDraft.offer,offer);
      await choose();
    }
    const upgraded=await info();assert(upgraded.level>=2&&upgraded.stats.picks.length);
    await p.keyboard.press('p');await click('home');
    await p.setViewportSize({width:390,height:844});await click('sim');await click('rule','survey');await click('start');
    await p.waitForTimeout(320);assert((await info()).portrait);assert((await info()).practice);
    await p.keyboard.press('p');await click('home');assert.equal(await p.evaluate(()=>YiQiSave.summary(false).id),0);
    assert.equal(await p.evaluate(()=>YiQiSave.summary(true).id),1);
    await p.locator('a[href*="classic"]').click();
    await p.waitForLoadState('load');assert(p.url().includes('/classic/'));
    const classic=await p.title();assert(/YiQi/i.test(classic));
    assert.equal(await p.locator('img').evaluateAll(els=>els.filter(i=>!i.naturalWidth).length),0);
    console.log(JSON.stringify({ver,classic,resources,firstAction:s.stats.firstMove,level:upgraded.level,restoredAt:restored.t,track:audio.track,musicRms:audio.musicRms,peak:audio.peak,errors:faults,consoleLog}));
    assert.deepEqual(faults,[]);
  }finally{
    if(browser)await browser.close();
    server?.close();server?.closeAllConnections()
  }
}
check().catch(e=>{console.error(e);process.exitCode=1});
