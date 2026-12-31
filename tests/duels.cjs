'use strict';
// Exercise all three warning patterns via cockpit controls. No game-state injection.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {once}=require('node:events'),assert=require('node:assert/strict');
const {serve}=require('../tools/preview.cjs');
const path=require('node:path');
const remote=process.argv.find(a=>/^https?:/.test(a));
const speed=Number(process.env.YiQi_TEST_SPEED||2);
const capture=process.env.YIQI_CAPTURE_DIR;
(async()=>{
  const server=remote?null:serve(0);
  if(server)await once(server,'listening');
  const base=remote||'http://127.0.0.1:'+server.address().port+'/';
  const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
  try{
    for(const [sector,kind,variant] of [[0,'leviathan',2],[1,'citadel',1],[2,'oracle',0]]){
      const p=await browser.newPage({viewport:{width:1600,height:900}});
      const faults=[];
      p.on('pageerror',e=>faults.push(e.message));
      p.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url())});
      const snapshot=()=>p.evaluate(()=>YiQiFlight.snapshot());
      const click=(op,id)=>p.locator('[data-do="'+op+'"]'+(id==null?'':'[data-id="'+id+'"]')).filter({visible:true}).last().click({timeout:5000});
      const press=k=>p.keyboard.press(k);
      const seen=new Set();
      async function shot(key){
        if(!capture||seen.has(key))return;
        seen.add(key);await p.screenshot({path:path.join(capture,kind+'-'+key+'.jpg'),quality:91});
      }
      if(speed!==1)await p.addInitScript(rate=>{
        const raf=requestAnimationFrame.bind(window),epoch=performance.now();
        window.requestAnimationFrame=fn=>raf(t=>fn(epoch+(t-epoch)*rate));
      },speed);
      await p.goto(base,{timeout:60000});
      if(!sector)await shot('base');
      await click('hangar');await click('weapon',variant);await click('back');
      await click('sim');await click('simMap');await click('sector',sector);await click('select',6*sector+5);
      await p.locator('[data-do=startAt]').last().click();await click('difficulty','story');
      if(!sector){await p.waitForTimeout(240);await shot('brief')}
      await click('start');await press('3');
      await p.waitForFunction(()=>YiQiFlight.snapshot().foes>0);
      await press('l');await press('p');
      const pin=await p.evaluate(()=>{
        const g=YiQiSave.resume(true),e=g.enemies.find(unit=>unit.id===g.p.lock);
        return {distance:e&&Math.round(YiQiCore.distance(g.p,e)),label:document.querySelector('#radarText').textContent}
      });
      assert.ok(pin.distance>0&&pin.label.endsWith('· '+pin.distance+' m'),JSON.stringify(pin));
      await press('p');
      let next=0,bossSeen=false,danger=false,peak=0,dir='',state,shieldAt=0,lockAt=4;
      const deadline=Date.now()+120000;
      while(Date.now()<deadline){
        state=await snapshot();assert.equal(state.assist,false);assert.equal(state.variant,variant);
        peak=Math.max(peak,state.audio.fxRms||0);
        if(state.screen==='end')break;
        if(state.screen==='upgrade'){
          if(dir)await p.keyboard.up(dir);dir='';
          if(!seen.has('upgrade')&&capture){await p.waitForTimeout(240);await shot('upgrade')}
          await click('choose',['fire','rate','wing','echo','critical','relay','scope','wall','armor'].find(k=>state.offer.includes(k))||state.offer[0]);continue;
        }
        assert.equal(state.screen,'battle');
        if(state.boss){
          assert.equal(state.boss,kind);bossSeen=true;
          if(state.threats&&await p.locator('#charge').isVisible()){
            const label=await p.locator('#charge').textContent();
            if(/^(冲撞|射线|爆破) [0-9.]+s$/.test(label)){danger=true;await shot('warning')}
          }
          if(state.ammo>=6)await shot('wave');
          const title=await p.locator('#bossTitle').innerText();
          if(title.includes('◇'))await shot('modules');
        }
        if(state.threats&&state.t>=shieldAt){await press('e');shieldAt=state.t+3}
        if(!state.stats.casts.dash&&state.t>2&&state.energy>=10){await press('Space');await shot('boost')}
        if(state.t>=lockAt){await press('l');lockAt=state.t+4}
        if(state.t>=next){
          const keys=await p.evaluate(()=>Array.from(document.querySelectorAll('#skills .skill:not(.rest,.live,.dry)'),el=>el.dataset.id));
          for(const [id,k] of [['scan','r'],['drone','c'],['pulse','q']])if(keys.includes(id)&&state.energy>=(id==='pulse'?47:0))await press(k);
          next=state.t+.75;
        }
        const move=state.x<372?'d':state.x>828?'a':dir||'a';
        if(move!==dir){if(dir)await p.keyboard.up(dir);dir=move;await p.keyboard.down(dir)}
        await p.waitForTimeout(65);
      }
      await p.waitForTimeout(260);await shot('end');
      console.log(JSON.stringify({kind,variant,version:state.version,speed,assist:state.assist,flight:state.flight,t:+state.t.toFixed(2),kills:state.kills,health:state.health,bossSeen,danger,peak,faults}));
      assert.deepEqual(faults,[]);assert.equal(state.screen,'end');assert(bossSeen&&danger&&peak>0&&state.stats.casts.dash>0);
      await p.close();
    }
  }finally{await browser.close();server?.close();server?.closeAllConnections()}
})().catch(e=>{console.error(e);process.exitCode=1});
