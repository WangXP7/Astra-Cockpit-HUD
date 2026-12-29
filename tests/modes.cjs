'use strict';
// node tests/modes.cjs [site-url]    ASTRA_TEST_SPEED=1 runs at normal frame time.
// Uses one clean, non-persistent browser page. All actions go through the interface.
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {serve}=require('../tools/preview.cjs');

const desktop={width:1366,height:768},phone={width:390,height:844};
const rules=['hunt','survey','defense','rescue','siege','convoy',
  'intercept','mines','salvage','escort','capture','boss'];
const skills={scan:'r',drone:'c',shield:'e',pulse:'q'};
const upgrades=['fire','rate','shatter','echo','wing','relay','armor','scope','arc','wall','cell'];
const speed=Number(process.env.ASTRA_TEST_SPEED||6);
assert.ok(Number.isFinite(speed)&&speed>=1&&speed<=10,'ASTRA_TEST_SPEED must be between 1 and 10');

async function check(){
  const url=process.argv[2], server=url?null:serve(0);
  let browser,p,touch=false,rule='setup';
  const errors=[],runs=[];
  const button=(op,id)=>p.locator('[data-do="'+op+'"]'+(id==null?'':'[data-id="'+id+'"]'))
    .filter({visible:true}).first();
  const use=async(op,id,options={})=>{
    const el=button(op,id);
    return touch?el.tap(options):el.click(options);
  };
  const waitScreen=screen=>p.waitForFunction(
    name=>window.AstraFlight?.snapshot().screen===name,screen);
  const read=()=>p.evaluate(()=>{
    const f=AstraFlight.snapshot();
    f.ready=[...document.querySelectorAll('#skills [data-do=cast]:not(.live,.rest,.dry)')].map(b=>b.dataset.id);
    return f;
  });
  const cast=async key=>{
    if(!touch)return p.keyboard.press(skills[key]);
    // A kill may bring up the upgrade dialog while the tap is being aimed.
    // Never bypass hit testing or dismiss an unrelated interaction failure.
    try{await use('cast',key,{timeout:600});}
    catch(e){if(e.name!=='TimeoutError'||(await read()).screen==='battle')throw e;}
  };
  const choose=async f=>{
    const pick=upgrades.find(k=>f.offer.includes(k))||f.offer[0];
    assert.ok(pick,'an upgrade must be selectable');
    await use('choose',pick);
    const after=await read();
    assert.equal(after.stats.picks[f.stats.picks.length],pick,'picked upgrade must be applied');
  };
  async function play(){
    const deadline=Date.now()+150000;
    let sawBoss=false,progress=false;
    while(Date.now()<deadline){
      const f=await read();
      assert.equal(f.rule,rule);
      assert.ok(f.hint.ratio>=0&&f.hint.ratio<=1&&f.hint.title&&f.hint.detail);
      if(f.boss)sawBoss=true;
      if(f.hint.ratio>0&&f.hint.ratio<1)progress=true;
      if(f.screen==='upgrade'){await choose(f);continue;}
      if(f.flight==='defeat')assert.fail(rule+' lost: '+await p.locator('#panel').innerText());
      if(f.screen==='transit'||f.screen==='end'){
        assert.equal(f.flight,rule==='boss'?'victory':'transit');
        assert.equal(f.hint.ratio,1);
        assert.ok(f.stats.times.length===1&&f.kills>0&&f.health>0);
        assert.ok(f.stats.picks.length&&f.level>1,'no growth recorded');
        assert.ok(f.stats.casts.scan>0,'no successful scan');
        assert.ok(progress,'no mission progress observed before completion');
        if(rule==='survey')assert.ok(f.stats.casts.scan>=2,'multiple survey beacons must be calibrated');
        if(rule==='boss')assert.ok(sawBoss,'boss must appear before victory');
        return f;
      }
      assert.equal(f.screen,'battle');
      const point=f.objective;
      const inBeacon=point?.label==='信标'&&Math.hypot(point.x-f.x,point.y-f.y)<=point.r;
      // Use the rendered skill indicators as the player would. One action per
      // observation keeps a new dialog from swallowing queued inputs.
      if(f.ready.includes('scan')&&(rule!=='survey'||inBeacon))await cast('scan');
      else if(f.ready.includes('drone')&&f.energy>=50)await cast('drone');
      else if(f.ready.includes('shield')&&f.energy>=25&&f.foes)await cast('shield');
      else if(f.ready.includes('pulse')&&f.energy>=36&&(f.foes>2||f.ammo>1))await cast('pulse');
      else await p.waitForTimeout(65);
    }
    assert.fail(rule+' did not complete within the wall-clock budget');
  }
  async function returnHome(won){
    if(rule==='hunt'||rule==='survey'){
      await use('jump');
      await p.waitForFunction(index=>AstraFlight.snapshot().stage===index,won.stage+1);
      // Crossing the XP threshold while aiming at pause may bring up the
      // next choice. Handle the actual panel, without forcing a covered button.
      for(let tries=0;tries<5;tries++){
        const now=await read();
        assert.equal(now.stage,won.stage+1);
        if(now.screen==='pause')break;
        if(now.screen==='upgrade'){await choose(now);continue}
        assert.equal(now.screen,'battle');
        if(touch){
          try{await use('pause',null,{timeout:720})}
          catch(err){if(err.name!=='TimeoutError'||(await read()).screen!=='upgrade')throw err}
        }else await p.keyboard.press('p');
      }
      assert.equal((await read()).screen,'pause');
    }
    await use('home');
    await waitScreen('home');
  }
  try{
    if(server)await once(server,'listening');
    const origin=url||'http://127.0.0.1:'+server.address().port+'/';
    browser=await chromium.launch({channel:process.env.CHANNEL||'msedge',
      args:['--disable-background-timer-throttling']});
    p=await browser.newPage({viewport:desktop,hasTouch:true,reducedMotion:'reduce'});
    p.setDefaultTimeout(16000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    if(speed!==1)await p.addInitScript(factor=>{
      // Advance only the browser frame timestamp. The app still handles every
      // fixed simulation step, collision, render, save, and transition itself.
      const frame=window.requestAnimationFrame.bind(window);
      const start=performance.now();
      window.requestAnimationFrame=callback=>frame(t=>callback(start+(t-start)*factor));
    },speed);
    await p.goto(origin,{waitUntil:'load',timeout:55000});
    await waitScreen('home');
    const first=await read();
    console.log(JSON.stringify({origin,version:first.version,browser:browser.version(),speed,desktop,phone}));
    await use('settings');await use('difficulty','story');await use('density','low');
    assert.ok(await button('difficulty','story').evaluate(el=>el.classList.contains('active')));
    await use('back');await use('hangar');await use('weapon',1);
    assert.ok(await button('weapon',1).evaluate(el=>el.classList.contains('active')));
    await use('back');await waitScreen('home');
    for(const [i,key] of rules.entries()){
      rule=key;touch=i%2===1;
      await p.setViewportSize(touch?phone:desktop);
      await use('sim');await waitScreen('sim');
      const available=await p.locator('#panel [data-do=rule]').evaluateAll(els=>els.map(el=>el.dataset.id));
      assert.deepEqual(available.sort(),[...rules].sort());
      await use('rule',rule);await waitScreen('brief');
      const stages=await p.locator('#panel [data-do=startAt]').count();
      assert.ok(stages>=2);
      assert.ok(await button('difficulty','story').evaluate(el=>el.classList.contains('active')));
      await use('start');await waitScreen('battle');
      if(!(await read()).assist)await use('assist');
      const f=await read();
      assert.ok(f.practice&&f.assist&&f.slot==='sim'&&f.variant===1);
      assert.equal(f.rule,rule);assert.equal(f.portrait,touch);
      assert.equal(f.stage,rule==='boss'?stages-1:0);
      const won=await play();
      const row={rule,input:touch?'touch':'mouse+keys',stage:won.stage+1,result:won.flight,
        seconds:+won.t.toFixed(1),kills:won.kills,picks:won.stats.picks.length,casts:won.stats.casts};
      runs.push(row);
      await returnHome(won);
      assert.deepEqual((await read()).profile,first.profile,'practice must not alter campaign rewards');
      console.log(JSON.stringify(row));
    }
    assert.deepEqual(errors,[]);
    console.log('Passed '+runs.length+' practice rules, two manual jumps and final-stage boss victory.');
  }catch(error){
    console.error('While testing '+rule,errors);
    if(p&&!p.isClosed()){
      const f=await read().catch(()=>null);
      if(f)console.error({screen:f.screen,rule:f.rule,stage:f.stage,t:f.t,hint:f.hint,casts:f.stats?.casts});
    }
    throw error;
  }finally{
    try{if(browser)await browser.close();}
    finally{server?.close();server?.closeAllConnections();}
  }
}
check().catch(error=>{console.error(error);process.exitCode=1;});
