'use strict';
// Exercise the real chart and flight controller with a fresh browser profile.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {serve}=require('../tools/preview.cjs');
const url=process.argv.slice(2).find(v=>/^https?:/.test(v));
const sizes=[[320,568],[360,640],[390,844],[412,915],[480,640],[500,560],[568,320],[640,360],[667,375],[740,540],[768,720],[768,1024],[820,1180],[844,390],[912,820],[1024,600],[1024,768],[1024,1366],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1080]];
(async()=>{
  let browser;
  const server=url?null:serve(0);if(server)await once(server,'listening');
  try{
    const root=url||'http://127.0.0.1:'+server.address().port+'/';
    browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
    const ctx=await browser.newContext({viewport:{width:1366,height:768},hasTouch:true});
    const p=await ctx.newPage(),touch=await ctx.newCDPSession(p),errors=[],issues=[];
    p.setDefaultTimeout(15000);
    p.on('pageerror',err=>errors.push(err.message));
    p.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])});
    const go=(key,id='')=>p.locator('#panel [data-do="'+key+'"]'+(id!==''?'[data-id="'+id+'"]':'')).first().click();
    const pin=id=>p.locator('.orbit-pin[data-id="'+id+'"]');
    const zoom=async()=>parseInt(await p.locator('.lens output').textContent());
    const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const reset=async()=>{await p.locator('[data-zoom=reset]').click();await settle()};
    const snap=()=>p.evaluate(()=>YiQiFlight.snapshot());
    const center=async el=>{const b=await el.boundingBox();return [b.x+b.width/2,b.y+b.height/2]};
    const gesture=(type,touchPoints=[])=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
    async function geometry(mode){
      for(const [width,height] of sizes){
        await p.setViewportSize({width,height});
        if(mode==='zoomed out'){await settle();await p.keyboard.press('-');await p.keyboard.press('-')}
        const results=await p.evaluate(async()=>{
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const errors=[],nodes=[...document.querySelectorAll('.astro button,.chart-label')];
          const boxes=nodes.map(el=>el.getBoundingClientRect());
          for(const [i,n] of nodes.entries()){
            const b=boxes[i];if(!b.width){errors.push('hidden '+n.className);continue}
            const target=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
            if(!n.contains(target)||b.left<-1||b.top<-1||b.right>innerWidth+1||b.bottom>innerHeight+1)
              errors.push('blocked/clipped '+(n.textContent||n.className)+' by '+(target?.className||'?'));
            if(!n.classList.contains('chart-label'))continue;
            for(let j=0;j<i;j++)if(nodes[j].classList.contains('chart-label')){
              const a=boxes[j];
              if(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>1)
                errors.push('overlap '+nodes[j].textContent+' '+n.textContent);
            }
          }
          return errors;
        });
        if(results.length)issues.push([mode,width,height,...results]);
      }
      await p.setViewportSize({width:1366,height:768});
    }
    await p.goto(root,{timeout:60000});
    await p.locator('#home [data-do=map]').click();
    assert.equal(await p.locator('.sectors .orbit-pin').count(),12);
    assert.equal(await p.locator('.anomaly').count(),4);
    await p.waitForFunction(()=>document.querySelector('.cosmos').width>0);
    await geometry('campaign');await geometry('zoomed out');
    await p.evaluate(()=>{
      const bg=document.querySelector('.cosmos').getContext('2d'),clear=bg.clearRect.bind(bg);
      window.chartPaints=0;bg.clearRect=(...args)=>{chartPaints++;return clear(...args)};
    });
    for(let i=0;i<10;i++)await p.keyboard.press('=');await settle();assert.equal(await zoom(),360);
    const paints=await p.evaluate(()=>chartPaints);
    for(let i=0;i<4;i++)await p.keyboard.press('=');await settle();
    assert.equal(await p.evaluate(()=>chartPaints),paints,'no redundant repaint at maximum zoom');
    await reset();
    await p.setViewportSize({width:320,height:568});await settle();await p.keyboard.press('-');await settle();
    await pin(4).locator('.chart-label').tap();assert.equal(await p.locator('.missions .active').getAttribute('data-id'),'24');
    await go('galaxy');await p.setViewportSize({width:1366,height:768});await settle();
    for(let i=0;i<2;i++){await go('sim');await go('simMap');await go('map')}
    await p.keyboard.press('Escape');assert.equal((await snap()).screen,'home');
    await p.locator('#home [data-do=map]').click();
    await reset();const [x,y]=await center(pin(0));
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+100,y+32,{steps:5});await p.mouse.up();await settle();
    assert.equal(await p.locator('.sectors').count(),1);assert(Math.abs((await center(pin(0)))[0]-x-100)<2);
    await p.mouse.wheel(0,-150);await p.waitForFunction(()=>parseInt(document.querySelector('.lens output').textContent)>100);
    const zoomed=await zoom();assert(Math.abs((await center(pin(0)))[0]-x-100)<2);
    await pin(0).click();assert.equal(await p.locator('.missions .orbit-pin').count(),6);
    assert.equal(await p.locator('.missions [aria-disabled=true]').count(),5);
    await pin(1).hover();assert.equal(await p.locator('.ast-locked').count(),1);
    await p.mouse.move(75,120);assert.equal(await p.locator('.ast-action .ast-go').count(),1);
    await pin(1).focus();await p.keyboard.press('Enter');assert.equal((await snap()).screen,'map');
    await p.keyboard.press('=');await settle();assert.equal(await zoom(),120);
    await pin(0).click();assert.equal((await snap()).screen,'brief');await p.keyboard.press('Escape');
    assert.equal(await zoom(),120);await go('galaxy');assert.equal(await zoom(),zoomed);await reset();assert.equal(await zoom(),100);
    await pin(11).click();await geometry('orbits');await go('voyages');await geometry('voyages');
    console.log('chart layout',sizes.length*4,JSON.stringify(issues));
    await go('galaxy');await go('map');await go('sim');await go('simMap');
    const ids=new Set();
    for(const [mode,count] of [['main',6],['branch',4]]){
      if(mode==='branch')await go('simVoyages');
      for(let s=0;s<12;s++){
        await pin(s).click();
        const values=await p.locator('.missions .orbit-pin:not([aria-disabled=true])').evaluateAll(els=>els.map(e=>+e.dataset.id));
        assert.deepEqual(values,Array.from({length:count},(_,i)=>(count===4?72:0)+s*count+i));
        values.forEach(id=>ids.add(id));
        await pin(values.at(-1)).click();assert.equal((await snap()).screen,'brief');
        assert.equal(await p.locator('#panel h2').innerText(),await p.evaluate(i=>YiQiCampaign.missions[i].title,values.at(-1)));
        await p.keyboard.press('Escape');assert.equal(await p.locator('.orbit-pin.active').getAttribute('data-id'),String(values.at(-1)));
        await go('galaxy');
      }
    }
    assert.equal(ids.size,120);
    await p.setViewportSize({width:390,height:844});await reset();
    const pair=d=>[{id:1,x:191-d,y:392},{id:2,x:191+d,y:392}];
    await gesture('touchStart',pair(45));await gesture('touchMove',pair(68));await gesture('touchMove',pair(90));await gesture('touchEnd');await settle();
    assert(Math.abs((await zoom())-200)<3);assert.equal(await p.locator('.sectors').count(),1);
    await reset();await pin(11).tap();await pin(119).tap();await go('start');
    const flight=await snap();assert.equal(flight.id,119);assert(flight.practice);
    await p.keyboard.press('p');await go('home');await p.locator('#home [data-do=sim]').tap();await go('simMap');await go('simVoyages');
    assert.equal(await p.locator('.sectors .current').getAttribute('data-id'),'11');
    await p.locator('.nav-resume').tap();assert.equal((await snap()).id,119);
    await p.keyboard.press('r');await p.keyboard.press('p');await go('home');
    await p.locator('#home [data-do=sim]').tap();await go('simMap');await go('simVoyages');
    await pin(11).tap();await pin(118).tap();await p.keyboard.press('Enter');
    assert.equal((await snap()).screen,'brief');await p.keyboard.press('Escape');
    await pin(119).tap();await p.keyboard.press('Enter');
    assert.equal((await snap()).stats.casts.scan,1,'Enter must preserve the suspended flight');
    assert.deepEqual(errors,[]);assert.deepEqual(issues,[]);
    console.log('PASS',root,flight.version,ids.size,'nodes, drag, wheel, keyboard, history, locks, pinch, launch and resume');
  }finally{await browser?.close();server?.close();server?.closeAllConnections()}
})().catch(e=>{console.error(e);process.exitCode=1});
