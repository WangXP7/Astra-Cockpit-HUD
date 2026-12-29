'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
  try{
    const p=await browser.newPage();
    const local=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    const click=(k,i='')=>p.locator('[data-do="'+k+'"]'+(i!==''?'[data-id="'+i+'"]':'')).filter({visible:true}).last().click();
    const snap=()=>p.evaluate(()=>AstraFlight.snapshot());
    const shot=name=>process.argv.includes('--capture')&&p.screenshot({path:path.resolve(__dirname,'../docs/evidence/'+name+'.jpg'),type:'jpeg',quality:91});
    if(process.argv.includes('--atlas')){
      await p.setViewportSize({width:1320,height:1110});await p.goto(local);await p.evaluate(async()=>{
document.getElementById('app').hidden=true;document.body.insertAdjacentHTML('beforeend','<main style="position:static;transform:none;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;width:100%;padding:5px;background:#01070d"></main>');
const main=document.querySelector('body>main');
const imgs=['ice','ember','rift','deep-space'].map(k=>{let im=new Image;im.src='assets/'+k+'.png';return im.decode()});await Promise.all(imgs);
const scenes=[];for(let i=0;i<12;i++){
const wrap=document.createElement('div'),c=document.createElement('canvas');c.style='display:block;width:432px;height:259px;';wrap.append(c);main.append(wrap);
const radar=document.createElement('canvas');radar.width=radar.height=140;const d=new AstraDisplay(c,radar,()=>AstraSave.data.settings);
const g=new AstraCore.Flight({id:i*6+1,practice:true,assist:true},e=>d.event(e));
g.tick(1/60);d.draw(g,1/60,false);scenes.push([g,d,c]);
}
await new Promise(r=>setTimeout(r,220));for(let [g,d,c] of scenes){
for(let j=0;j<108;j++)g.tick(1/60);
d.draw(g,.016,false);
const z=c.getContext('2d');z.save();z.resetTransform();z.font='600 22px Microsoft YaHei';z.fillStyle='#e6f7ff';z.fillText(String(g.sector.id+1).padStart(2,'0')+'  '+g.sector.name,14,31);z.restore()}
});await p.setViewportSize({width:1320,height:1064});await shot('05-atlas');
    }else{
      await p.setViewportSize({width:1920,height:1080});await p.goto(local);await click('sim');await click('simMap');await click('sector',10);await click('select',61);await click('difficulty','ace');await click('start');await p.keyboard.press('t');let peak=0,fps=[],modes=[];await p.evaluate(()=>{window.samples=[];let prev=0;function frame(t){if(prev&&AstraFlight.snapshot().screen==='battle')window.samples.push(t-prev);prev=t;requestAnimationFrame(frame)}requestAnimationFrame(frame)});for(let i=0;i<88;i++){let s=await snap();if(s.screen==='upgrade'){await click('choose',s.offer.at(-1));continue}if(s.screen!=='battle')break;if(i%13===0)await p.keyboard.press('e');if(s.t>3.2)fps.push(s.fps);if(s.foes+s.ammo>peak&&s.t>2.5){peak=s.foes+s.ammo;if(s.t<9)await shot('05-after')}if(s.t>=13.5)break;await p.waitForTimeout(180)}console.log('sample',await p.evaluate(()=>{let f=samples.slice(7).sort((a,b)=>a-b);return [f.length,...[.5,.9,.95,.99].map(v=>f[Math.floor(f.length*v)].toFixed(2)),f.filter(x=>x>40).length]}),'FPS',Math.min(...fps),Math.max(...fps),'peak',peak,(await snap()).t)
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
