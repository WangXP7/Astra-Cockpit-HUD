'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
  try{
    const p=await browser.newPage({viewport:{width:1366,height:768}});
    const errors=[];p.on('pageerror',err=>errors.push(err.message));
    const local=process.argv.slice(2).find(v=>/^https?:/.test(v))||pathToFileURL(path.resolve(__dirname,'../index.html')).href;
    const click=(k,i='')=>p.locator('[data-do="'+k+'"]'+(i!==''?'[data-id="'+i+'"]':'')).filter({visible:true}).last().click();
    const snap=()=>p.evaluate(()=>YiQiFlight.snapshot());
    const shot=name=>process.argv.includes(name.startsWith('10-')?'--journal':'--capture')&&p.screenshot({path:path.resolve(__dirname,'../docs/evidence/'+name+'.jpg'),type:'jpeg',quality:91});
    await p.addInitScript(f=>{const raf=requestAnimationFrame.bind(window),z=performance.now();window.requestAnimationFrame=cb=>raf(t=>cb(z+(t-z)*f))},5);await p.goto(local,{timeout:60000});await click('settings');await click('difficulty','story');await click('density','low');await click('back');await click('hangar');await click('weapon',1);await click('back');await click('play');await click('start');await p.waitForTimeout(95);await p.keyboard.press('p');await click('home');await click('voyages');await click('sector',0);await click('select',72);await click('start');await p.keyboard.press('t');await p.keyboard.press('3');
let z=-1,seen=new Set,done=false,start=Date.now();while(Date.now()-start<285000){
let v=await snap();if(!seen.has(v.stage)){console.log('stage',v.stage,v.rule,v.t.toFixed(2),v.route);seen.add(v.stage)}
if(v.screen==='end'){console.log(v.flight,v.level,v.t,v.maneuvers);assert.equal(v.flight,'victory');done=true;break}
if(v.screen==='transit'){
if(v.fork){
await p.waitForTimeout(220);await shot('07-route-'+v.stage);
const ix=v.stage;
if(ix===1){
await p.keyboard.press('Enter');assert((await snap()).fork);
await click('home');await p.reload();await click('voyages');await click('resume','voyage');assert((await snap()).fork);
}
await click('decide',ix===1?1:0);v=await snap();assert(!v.fork);assert.equal(v.route[ix],ix===1?1:0);
if(ix===5){
await p.reload();await click('voyages');await click('resume','voyage');v=await snap();assert.deepEqual(v.route,{1:1,5:0});assert.equal(v.screen,'transit');
}
}
await click('jump');continue
}
if(v.screen==='upgrade'){await click('choose',['fire','rate','wing','relay','armor','repair','scope','cell','critical','arc'].find(k=>v.offer.includes(k))||v.offer[0]);continue}
if(v.screen==='battle'){
const point=v.objective;
if(v.rule!=='survey'||point?.label==='信标'&&Math.hypot(v.x-point.x,v.y-point.y)<point.r)await p.keyboard.press('r');
if(v.t-z>.62){z=v.t;for(const k of ['c','e','q'])await p.keyboard.press(k)}
}
await p.waitForTimeout(55)
}
assert(done);await p.waitForTimeout(250);await shot('07-return');console.log('records',await p.evaluate(()=>[YiQiSave.summary(false),YiQiSave.summary('voyage'),YiQiSave.data.records['72']]));assert.equal(await p.evaluate(()=>YiQiSave.summary(false).id),0);assert.equal(await p.evaluate(()=>YiQiSave.summary('voyage')),null);await click('home');await p.reload();assert.equal(await p.evaluate(()=>!!YiQiSave.data.records[72]),true)
    const record=await p.evaluate(()=>YiQiSave.data.records[72]);
    assert.equal(record.routes,4);assert.equal(record.best.weapon,1);
    await click('logbook');await click('entry',72);
    const log=await p.locator('#panel').innerText();
    assert.match(log,/BA\s+启用旧船台/);assert(log.includes(String(record.score)));
    await p.waitForTimeout(250);await shot('10-journal');
    await click('replayEntry',72);assert.equal((await snap()).screen,'brief');
    await click('back');assert.equal((await snap()).screen,'entry');
    await click('back');await click('back');assert.equal((await snap()).screen,'home');
    assert.equal(await p.evaluate(()=>YiQiSave.summary(false).id),0);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
