'use strict';
// Real game inputs, separate browser profile. No synthetic save or game-state mutation.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const base=process.argv.slice(2).find(v=>/^https?:/.test(v))||pathToFileURL(path.resolve(__dirname,'../index.html')).href;
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
  try{
    const context=await browser.newContext({viewport:{width:1366,height:768},hasTouch:true});
    const p=await context.newPage();
    const errors=[];
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
    p.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])});
    p.setDefaultTimeout(14000);
    const el=(k,n)=>p.locator('[data-do="'+k+'"]'+(n!=null?'[data-id="'+n+'"]':'')).filter({visible:true}).last();
    const click=(k,n)=>el(k,n).click(),tap=(k,n)=>el(k,n).tap();
    const snap=()=>p.evaluate(()=>AstraFlight.snapshot());
    const read=()=>p.evaluate(()=>AstraSave.data);
    const shot=async name=>{
      if(!process.argv.includes('--capture'))return;
      await p.waitForTimeout(300);
      await p.screenshot({path:path.resolve(__dirname,'../docs/evidence/'+name+'.jpg'),type:'jpeg',quality:91})
    };
    const order=['fire','rate','wing','relay','armor','repair','scope','cell','critical','arc'];
    const key=k=>p.keyboard.press(k);
    const fly=async autopilot=>{
      let last=-2;
      const until=Date.now()+140000;
      while(Date.now()<until){
        const f=await snap();
        if(f.screen==='end')return f;
        if(f.screen==='upgrade'){await click('choose',order.find(k=>f.offer.includes(k))||f.offer[0]);continue}
        if(f.screen==='transit'){await click('jump');continue}
        if(autopilot&&f.screen==='battle'&&f.t-last>.7){
          last=f.t;
          for(const k of ['r','c','e','q'])await key(k)
        }
        await p.waitForTimeout(55)
      }
      throw Error('Mission timed out '+JSON.stringify(await snap()))
    };
    const factor=Number(process.env.ASTRA_TEST_SPEED||4);
    await p.addInitScript(n=>{
      const raf=requestAnimationFrame.bind(window),start=performance.now();
      window.requestAnimationFrame=cb=>raf(t=>cb(start+(t-start)*n))
    },factor);
    await p.goto(base,{timeout:60000});console.log('first flight',base,(await snap()).version,'clock',factor);
    await click('hangar');await click('weapon',1);await click('yard');await click('previewPaint',1);
    assert(await el('equipPaint').isDisabled());assert.equal((await read()).bank,0);
    await click('back');await click('back');await click('play');await click('difficulty','story');
    await click('start');await key('t');await key('3');
    const won=await fly(true),record=(await read()).records[0];
    assert.equal(won.flight,'victory');assert.equal(won.audio.scene,'victory');
    assert.equal(record.stars,3);assert.equal(record.best.paint,0);assert.equal(record.best.weapon,1);
    assert.equal(won.profile.bank,5);assert.equal(won.profile.next,1);
    console.log('won',won.t.toFixed(2),won.level,record);
    await click('yard',1);assert(await el('equipPaint',1).isEnabled());await click('equipPaint',1);
    assert.equal((await snap()).profile.bank,0);assert.equal((await snap()).profile.paint,1);
    assert(await el('equipPaint',1).isDisabled());await click('previewPaint',12);
    assert(await el('equipPaint',12).isDisabled());await click('previewPaint',1);
    await p.waitForTimeout(1350);await shot('10-yard');
    await click('back');assert.equal((await snap()).screen,'end');await click('logbook',0);
    await click('entry',0);assert.match(await p.locator('#panel').innerText(),/原厂象牙/);
    await click('back');await click('back');assert.equal((await snap()).screen,'end');
    // Keep a completed result open while a second page advances the next mission.
    const b=await p.context().newPage();
    b.on('pageerror',e=>errors.push(e.message));
    await b.goto(base,{timeout:60000});
    const other=k=>b.locator('[data-do="'+k+'"]').filter({visible:true}).last().click();
    await other('play');await other('start');await b.keyboard.press('r');await b.keyboard.press('p');await other('home');
    const checkpoint=await b.evaluate(()=>AstraSave.summary(false));
    assert.equal(checkpoint.id,1);await b.close();await p.bringToFront();
    await click('retry');assert.equal((await snap()).screen,'conflict');
    await click('home');assert.deepEqual(await p.evaluate(()=>AstraSave.summary(false)),checkpoint);
    await p.reload();
    console.log('PASS stale result blocked, new checkpoint survives',checkpoint);
    assert.deepEqual((await read()).paint,{owned:[1],active:1});assert.equal((await read()).bank,0);
    await p.setViewportSize({width:320,height:568});await tap('logbook');
    await tap('logSector',11);assert(await el('entry',71).isDisabled());
    await tap('logSector',0);await tap('entry',0);await tap('replayEntry',0);
    assert.equal((await snap()).screen,'brief');await tap('back');await tap('back');await tap('back');
    await tap('hangar');await tap('yard');await tap('previewPaint',0);await tap('equipPaint',0);
    assert.equal((await read()).paint.active,0);await tap('previewPaint',1);await tap('equipPaint',1);
    assert.deepEqual((await read()).paint,{owned:[1],active:1});assert.equal((await read()).bank,0);
    await tap('back');await tap('back');await tap('play');
    assert.equal((await snap()).stats.casts.scan,1);assert.equal((await snap()).id,1);await key('p');await tap('home');await p.reload();
    await tap('play');const next=await snap();
    assert.equal(next.id,1);assert.equal(next.profile.paint,1);await key('p');await tap('home');
    await p.setViewportSize({width:1366,height:768});
    await click('sim');await click('simMap');await click('sector',10);await click('select',61);
    await click('difficulty','ace');await click('start');if((await snap()).assist)await key('t');
    const lost=await fly(false);console.log('lost',lost.t.toFixed(2),lost.audio.scene,lost.rule);
    assert.equal(lost.flight,'defeat');assert.equal(lost.audio.scene,'defeat');assert.equal(lost.id,61);
    await shot('10-defeat');await click('retry');const retry=await snap();
    assert.equal(retry.screen,'battle');assert.equal(retry.audio.scene,'flight');assert.equal(retry.id,61);
    assert(retry.health>=110&&retry.t<3);assert.equal(retry.stage,0);assert.equal(retry.profile.paint,1);
    await key('p');await click('home');await click('play');assert.equal((await snap()).id,1);
    assert.deepEqual((await read()).records[0],record);assert.equal((await read()).stats.missions,1);
    assert.deepEqual(errors,[]);console.log('PASS mission, preview, exchange, archive, touch, reload, defeat and retry')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
