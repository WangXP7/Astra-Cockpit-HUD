'use strict';
// Synthetic endgame profile imported through Settings. No claims of measured gameplay.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const root=process.argv[2]||pathToFileURL(path.resolve(__dirname,'../index.html')).href;
  const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
  try{
    const p=await browser.newPage({hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'}),errors=[];
    p.setDefaultTimeout(14500);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])});
    const click=(op,n)=>p.locator('[data-do="'+op+'"]'+(n!=null?'[data-id="'+n+'"]':'')).filter({visible:true}).last().tap();
    await p.goto(root,{timeout:60000});
    const seed=await p.evaluate(()=>{
      const file=JSON.parse(AstraSave.dump()),missions=AstraCampaign.missions;
      file.profile.earned=648;file.profile.bank=606;file.profile.paint={owned:[12],active:12};
      file.profile.stats={missions:606,score:14069334,time:48196,kills:238805};
      file.profile.settings.variant=2;
      for(const m of missions){
        file.profile.records[m.id]={stars:3,score:110920,time:400,weapon:2,best:{weapon:2,difficulty:'ace',kills:544,combo:241,time:528,paint:12},...(m.voyage?{routes:15}:{})}
      }
      return JSON.stringify(file)
    });
    await click('settings');await p.locator('#file').setInputFiles({name:'complete.json',mimeType:'application/json',buffer:Buffer.from(seed)});await click('importOK');
    await p.reload({timeout:60000});assert.equal(await p.locator('#points').innerText(),'606');
    const sizes=[[320,568],[360,640],[375,667],[390,844],[417,915],[568,320],[640,360],[667,375],[844,390],[915,412],[740,540],[768,1024],[1024,768],[1366,768],[1920,1080]];
    const check=async op=>{
      for(const [width,height] of sizes){
        await p.setViewportSize({width,height});
        const problems=await p.evaluate(async op=>{
          await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
          const parent=document.querySelector(op==='home'?'#home':'#panel'),faults=[];
          if(parent.scrollWidth>parent.clientWidth+2)faults.push('horizontal overflow');
          for(const el of parent.querySelectorAll('button,.record b,.logroutes,.stats b')){
            const b=el.getBoundingClientRect(),s=getComputedStyle(el);
            if(!b.width||!b.height)continue;
            if(el.scrollWidth>el.clientWidth+1)faults.push('clip '+el.textContent.slice(0,18));
            if(el.matches('.menu-row button,.record b,.stats b,.logroutes')){
              const t=document.createRange();t.selectNodeContents(el);
              if(t.getBoundingClientRect().height>parseFloat(s.lineHeight)*1.36)faults.push('wrap '+el.textContent.slice(0,20))
            }
          }
          if(op==='home'){
            const points=document.querySelector('#points'),badge=points.getBoundingClientRect();
            const label=Array.from(points.parentNode.childNodes).find(n=>n.nodeType===3&&n.textContent.includes('机库'));
            const t=document.createRange();t.selectNodeContents(label);const b=t.getBoundingClientRect();
            if(Math.min(b.right,badge.right)>Math.max(b.left,badge.left)&&Math.min(b.bottom,badge.bottom)>Math.max(b.top,badge.top))
              faults.push('badge overlaps label')
          }
          return faults
        },op);
        if(problems.length)errors.push([op,width,height,...new Set(problems)])
      }
    };
    await check('home');await click('logbook');
    for(const i of [11,6,8]){
      await click('logSector',i);
      assert.equal(await p.locator('button.record:enabled').count(),10);
      assert.equal(await p.locator('.logroutes').count(),4);
      await check('sector '+(i+1))
    }
    await click('logSector',11);
    await p.setViewportSize({width:320,height:568});
    await click('entry',119);
    assert.equal(await p.locator('#panel p.tone').count(),4);
    await click('replayEntry',119);await click('start');
    const f=await p.evaluate(()=>AstraFlight.snapshot());
    assert.equal(f.id,119);assert.equal(f.slot,'voyage');assert.equal(f.profile.paint,12);
    assert.equal(f.profile.bank,606);
    console.log('completed profile',root,f.version,sizes.length*4,'layouts',JSON.stringify(errors));
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
