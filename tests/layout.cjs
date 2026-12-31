'use strict';
// Browser geometry, focus and touch controls. Uses a clean temporary browser context.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const url=process.argv.slice(2).find(x=>/^http/.test(x))||pathToFileURL(path.resolve(__dirname,'../index.html')).href;
const sizes=[[320,568],[360,640],[375,667],[390,844],[412,915],[568,320],[640,360],[844,390],[915,412],[660,520],[740,540],[768,1024],[820,1180],[1024,1366],[912,820],[901,644],[1024,600],[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1080]];
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
  try{
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
    p.setDefaultTimeout(15000);
    const faults=[],layout=[],checked=[];
    p.on('pageerror',err=>{console.error(err.message);faults.push(err.message)});
    p.on('response',r=>{if(r.status()>=400)faults.push([r.url(),r.status()])});
    const click=(action,id)=>p.locator('[data-do="'+action+'"]'+(id!=null?'[data-id="'+id+'"]':'')).filter({visible:true}).last().tap();
    const snap=()=>p.evaluate(()=>YiQiFlight.snapshot());
    const save=name=>process.argv.includes('--capture')&&p.screenshot({path:path.resolve(__dirname,'../docs/evidence/'+name+'.jpg'),type:'jpeg',quality:91});
    async function check(group,samples=sizes){
      const issues=[];
      for(const [width,height] of samples){
        await p.setViewportSize({width,height});
        const result=await p.evaluate(async group=>{
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          const q=a=>document.querySelector(a);
          const menu=group!=='home'&&group!=='battle';
          const parent=menu?q('#panel'):q(group==='home'?'#home':'#bridge');
          const area=parent.getBoundingClientRect();
          const issues=[],eps=2;
          if(parent.scrollWidth>area.width+eps)issues.push('horizontal overflow '+parent.scrollWidth);
          if(!menu&&parent.scrollHeight>area.height+eps)issues.push('vertical overflow '+parent.scrollHeight);
          for(const el of parent.querySelectorAll('button,a,input,.reading,#taskName,#taskTip,#title,#stage,#hero,#space,.instrument,.skill small,#vitals,.brand,#progress,#version')){
            const b=el.getBoundingClientRect();
            if(!b.width||!b.height)continue;
            const name=el.id||el.dataset.do||el.className;
            if(b.left<area.left-eps||b.right>area.right+eps||!menu&&(b.top<area.top-eps||b.bottom>area.bottom+eps))issues.push('out '+name);
            // Orbital labels intentionally extend beyond circular hit targets. tests/atlas.cjs checks them separately.
            if(!el.matches('.orbit-pin')&&el.matches('button,#title,#stage,.reading,#taskName,#taskTip,#version')&&el.scrollWidth>el.clientWidth+eps)issues.push('clip '+name+' '+el.scrollWidth+'/'+el.clientWidth);
            if(!menu&&el.matches('button,a,input')){
              const target=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
              if(!el.contains(target))issues.push('blocked '+name+' by '+(target?.id||target?.className||target?.tagName));
              if(el.matches('.skill')&&(b.width<43||b.height<42))issues.push('hitbox '+name);
              if(el.matches('.skill')){
                const parts=[...el.querySelectorAll('b,small,kbd')].map(n=>n.getBoundingClientRect()).filter(r=>r.width&&r.height);
                for(let i=0;i<parts.length;i++)for(const other of parts.slice(i+1)){
                  const a=parts[i];
                  if(Math.min(a.right,other.right)>Math.max(a.left,other.left)+1&&Math.min(a.bottom,other.bottom)>Math.max(a.top,other.top)+1)issues.push('labels overlap '+name);
                }
              }
            }
          }
          if(group==='home'&&q('main').getBoundingClientRect().bottom>q('footer').getBoundingClientRect().top+4)issues.push('menu crosses footer');
          return issues;
        },group);
        if(result.length)issues.push([width,height,group,...new Set(result)]);
      }
      layout.push(...issues);checked.push([group,samples.length]);
      if(issues.length)console.log(JSON.stringify(issues));
    }
    // Give the viewport sweep time to finish before auto-fire opens a level-up dialog.
    await p.addInitScript(()=>{const frame=requestAnimationFrame.bind(window),start=performance.now();window.requestAnimationFrame=cb=>frame(t=>cb(start+(t-start)*.4))});
    await p.goto(url,{timeout:60000});
    console.log('layout',url,(await snap()).version);
    await check('home');
    const mini=[sizes[0],sizes[3],sizes[5],sizes[7],sizes[11],sizes[18]];
    for(const op of ['map','voyages','logbook','settings','hangar','help','sim']){
      await click(op);await check(op,mini);
      if(op==='hangar'){await click('yard');await check('yard',mini);await click('back')}
      if(op!=='sim')await click('back')
    }
    await click('rule','survey');await check('brief',mini);await click('start');
    await click('tactics');await check('tactics',mini);
    const t=(await snap()).t;
    await click('help');assert.match(await p.locator('#panel').innerText(),/静默拆雷/);
    await click('back');await click('systems');await click('pilotPower','guard');await click('back');
    assert.equal((await snap()).t,t);assert.equal((await snap()).power,'guard');
    await click('back');
    await check('battle');
    assert.equal((await snap()).screen,'battle');
    await p.setViewportSize({width:768,height:1024});
    await p.locator('#sidePowers button[data-id=combat]').tap();
    assert.equal((await snap()).power,'combat');
    await click('assist');
    await p.waitForSelector('#sk-scan.cue');
    await save('08-tablet');await p.setViewportSize({width:390,height:844});
    await p.waitForTimeout(100);await save('08-beacon');
    await click('tactics');await save('08-help');
    assert.match(await p.locator('#panel').innerText(),/当前可用 · 扫描/);
    await click('resumeGame');await click('cast','scan');
    assert.equal((await snap()).stats.casts.scan,1);assert(!(await p.locator('#sk-scan.cue').count()));
    assert.equal((await snap()).slot,'sim');
    await p.keyboard.press('h');
    assert.equal((await snap()).screen,'tactics');await p.keyboard.press('Escape');
    await p.keyboard.press('p');await click('settings');
    await p.keyboard.press('Tab');
    assert(await p.evaluate(()=>document.activeElement.closest('#panel')!==null));
    await p.keyboard.press('Escape');assert.equal((await snap()).screen,'pause');
    await click('home');console.log('checks',checked,'issues',layout.length,'page errors',faults);
    assert.deepEqual(faults,[]);assert.deepEqual(layout,[]);
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
