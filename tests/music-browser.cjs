'use strict';
// Default: normal game controls. --audio-only: real audio engine without the game UI.
const assert=require('node:assert/strict'),{chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {once}=require('node:events'),{serve}=require('../tools/preview.cjs');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');

// Tap the final stereo signal without replacing the speaker connection. Also
// sample the raw score to measure attenuation independently of the composition.
function instrument(){
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(...args){
    if(args[0]===this.context.destination)window.output=this;
    if(this instanceof AudioBufferSourceNode&&this.buffer?.duration>60){
      window.pcm=this.buffer;
      window.raw=this.context.createAnalyser();
      connect.call(this,raw);
    }
    return connect.apply(this,args);
  };
  window.decks=[];
  window.Audio=class extends Audio{constructor(){super();decks.push(this)}};
}

async function measureMix(){
  const a=YiQiAudio,c=output.context,wait=ms=>new Promise(r=>setTimeout(r,ms));
  const module=URL.createObjectURL(new Blob([`class StereoMeter extends AudioWorkletProcessor {
      process([[l,r=l]]){
        if(!l)return true;
        let left=0,right=0,side=0,peak=0;
        for(let i=0;i<l.length;i++){
          left+=l[i]**2;right+=r[i]**2;side+=(l[i]-r[i])**2;
          peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));
        }
        this.port.postMessage({left,right,side,peak,n:l.length});return true;
      }
    }
    registerProcessor('stereo-meter',StereoMeter)`],{type:'text/javascript'}));
  await c.audioWorklet.addModule(module);URL.revokeObjectURL(module);
  const tap=new AudioWorkletNode(c,'stereo-meter',{numberOfOutputs:0});
  const blocks=[];tap.port.onmessage=e=>blocks.push(e.data);output.connect(tap);
  function sample(){
    let l=0,r=0,s=0,n=0,peak=0;
    for(const b of blocks){l+=b.left;r+=b.right;s+=b.side;n+=b.n;peak=Math.max(peak,b.peak)}
    blocks.length=0;
    return {peak,rms:Math.sqrt((l+r)/(2*n)),side:Math.sqrt(s/n),pan:(r-l)/(r+l),seconds:n/c.sampleRate};
  }
  // The render thread can advance between the two analyser reads. Take
  // the median of five paired windows before the next envelope change.
  const ratio=async()=>{
    const data=new Float32Array(raw.fftSize),values=[];
    for(let i=0;i<5;i++){
      if(i)await wait(8);
      raw.getFloatTimeDomainData(data);
      values.push(a.status().musicRms/Math.sqrt(data.reduce((v,x)=>v+x*x,0)/data.length));
    }
    return values.sort((x,y)=>x-y)[2];
  };
  a.set({music:.5,fx:.62});await wait(240);
  const normal=await ratio();a.sfx('warn');await wait(100);const duck=await ratio();
  a.sfx('shieldBreak');await wait(90);const overlap=await ratio();
  await wait(950);const recovered=await ratio();
  a.sfx('warn');await wait(110);a.set({fx:0});await wait(145);
  const fxOff=a.status(),reset=await ratio(),blocked=a.sfx('shot');
  a.set({music:0,fx:1});await wait(350);
  const musicOff=a.status(),weapons=[];
  for(const cue of ['shot','shot','lanceShot','missileShot']){
    sample();const fired=a.sfx(cue),repeat=a.sfx(cue);
    await wait(115);const front=sample();await wait(145);const tail=sample();
    await wait(370);weapons.push({cue,fired,repeat,front,tail,voices:a.status().voices});
  }
  // The warning oscillator is deterministic, so a near-centre pan and the
  // half-volume setting can be checked against the identical centred cue.
  const gains=[];
  for(const [fx,pan] of [[1,0],[1,.001],[.5,0]]){
    a.set({fx});await wait(120);sample();a.sfx('warn',pan);await wait(400);
    gains.push(sample().peak);
  }
  a.set({music:1,fx:1});
  for(let i=0;i<400&&!a.status().playing&&!a.status().error;i++)await wait(25);
  if(!a.status().playing)throw Error(a.status().error||'Music did not resume');
  await wait(600);sample();
  const names='shot lanceShot missileShot shieldHit shieldBreak boom hurt hit warn jump dash pulse level elite drone click pickup lock heal shield win lose'.split(' ');
  let warnings=0,maxVoices=0;
  for(let i=0;i<100;i++){
    for(const name of names){
      const ok=a.sfx(name,Math.sin(i*.37));if(ok&&name==='warn')warnings++;
    }
    maxVoices=Math.max(maxVoices,a.status().voices);await wait(50);
  }
  const stress=sample();await wait(2050);output.disconnect(tap);
  return {normal,duck,overlap,recovered,reset,blocked,fxOff,musicOff,weapons,gains,stress,warnings,maxVoices,end:a.status()};
}

function checkMix(m){
  const {normal,duck,overlap,recovered,reset,weapons,stress,warnings,maxVoices}=m;
  console.log('music gain', {normal,duck,overlap,recovered,reset},'stress',stress,{warnings,maxVoices});
  console.table(weapons.map(({cue,front,tail})=>({cue,peak:front.peak,rms:front.rms,pan:front.pan,tail:tail.rms,width:tail.side})));
  for(const v of [normal,recovered,reset])assert(Math.abs(v-.47)<.045,'music volume or duck release');
  for(const v of [duck,overlap])assert(v>.19&&v<.32,'warning duck');
  assert.equal(m.fxOff.fxRms,0);assert.equal(m.fxOff.voices,0);assert(!m.blocked);
  assert.equal(m.musicOff.musicRms,0);assert(m.musicOff.fxRms>0);
  const [centre,near,half]=m.gains;
  assert(Math.abs(near/centre-1)<.1&&Math.abs(half/centre-.5)<.08,'centre pan / FX volume '+m.gains);
  for(const w of weapons){
    assert(w.fired&&!w.repeat&&w.voices===0,w.cue+' cooldown / release');
    assert(w.front.peak>.12&&w.front.peak<.95&&w.front.rms>.025,w.cue+' transient');
  }
  const [left,right,lance,missile]=weapons;
  assert(left.front.pan<-.08&&right.front.pan>.08,'barrels alternate');
  assert(lance.tail.side>.003&&missile.tail.side>.008,'stereo tails');
  assert(missile.tail.rms>1.4*Math.max(left.tail.rms,right.tail.rms),'motor sustain');
  assert(stress.seconds>4&&stress.peak<.98&&stress.rms>.05&&stress.peak>stress.rms*2.5,'mix headroom');
  assert(warnings>=9&&maxVoices<=70);assert.equal(m.end.voices,0);assert.equal(m.end.error,'');
}
async function independent(browser,root){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yiqi-music-'));
  const html=src=>'<button onclick="YiQiAudio.unlock()">Start</button><script src="'+src+'"></script>';
  const file=path.join(dir,'player.html');
  try{
    await fs.writeFile(file,html(pathToFileURL(path.resolve(__dirname,'../flight/audio.js')).href));
    for(const mode of ['buffer','media']){
      const p=await browser.newPage(),errors=[],requests=[];
      p.setDefaultTimeout(15000);
      p.on('pageerror',e=>errors.push(e.message));
      p.on('response',r=>{if(r.status()>=400)errors.push(r.url());if(r.url().endsWith('.mp3'))requests.push(r.url())});
      await p.addInitScript(instrument);
      if(mode==='buffer')await p.route(root,r=>r.fulfill({contentType:'text/html',body:html('flight/audio.js')}));
      await p.goto(mode==='buffer'?root:pathToFileURL(file).href);
      const status=()=>p.evaluate(()=>YiQiAudio.status());
      const call=(key,...args)=>p.evaluate(([key,args])=>YiQiAudio[key](...args),[key,args]);
      const set=options=>call('set',options),scene=(name,i=0)=>call('scene',name,i);
      const durations={beacon:80,intercept:94.54546,eclipse:93,lance:102.09,leviathan:72.32877};
      const checked=new Set();
      async function audible(track){
        await p.waitForFunction(name=>{
          const s=YiQiAudio.status();
          return s.playing&&s.track===name&&s.target===name&&s.currentTime>.22&&
            (s.engine==='media'?decks.some(d=>!d.paused&&d.volume>0&&d.dataset.track===name):s.musicRms>.0001);
        },track);
        const s=await status();assert.equal(s.error,'');assert.equal(s.engine,mode);
        assert(Math.abs(s.duration-durations[track])<.08,track+' duration '+s.duration);
        if(mode==='buffer'&&!checked.has(track)){
          const levels=await p.evaluate(()=>{
            let peak=0,energy=0,seam=0;
            for(let ch=0;ch<pcm.numberOfChannels;ch++){
              const data=pcm.getChannelData(ch);
              for(let i=0;i<data.length;i++){peak=Math.max(peak,Math.abs(data[i]));energy+=data[i]**2}
              seam=Math.max(seam,Math.abs(data[0]-data[data.length-1]));
            }
            return {peak,rms:Math.sqrt(energy/pcm.length/pcm.numberOfChannels),seam,channels:pcm.numberOfChannels};
          });
          assert.equal(levels.channels,2);assert(levels.peak<.75&&levels.rms>.08&&levels.rms<.12,track+' decoded levels');
          if(['beacon','intercept','leviathan'].includes(track))assert(levels.seam<.015,track+' loop seam');
          checked.add(track);
        }
        return s.currentTime;
      }
      assert(!(await status()).unlocked);await p.click('button');await audible('beacon');
      for(const [index,track] of ['intercept','eclipse','lance'].entries()){
        await scene('flight',index);await audible(track);
      }
      await scene('boss');await audible('leviathan');
      await p.waitForTimeout(800);
      await p.evaluate(()=>dispatchEvent(new Event('pagehide')));await p.waitForTimeout(210);
      const hidden=await status();assert(hidden.paused&&!hidden.playing&&!hidden.rms);
      await p.evaluate(()=>dispatchEvent(new Event('pageshow')));await audible('leviathan');
      await call('pause',true);await p.waitForTimeout(220);
      const held=await status();assert(held.paused&&!held.playing&&!held.rms);
      await p.evaluate(()=>{dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('pageshow'))});
      assert((await status()).paused);assert.equal((await status()).currentTime,held.currentTime);
      await call('pause',false);assert(await audible('leviathan')>=held.currentTime-.05);
      await call('sfx','jump');await set({mute:true});await p.waitForTimeout(220);
      const muted=await status();assert(!muted.playing&&!muted.voices&&!muted.rms);assert(!await call('sfx','warn'));
      if(mode==='media')assert(await p.evaluate(()=>decks.every(d=>d.paused)));
      await set({mute:false});await audible('leviathan');
      await scene('victory');assert(Math.abs(await audible('beacon')-12*240/84)<1);
      await scene('flight');await audible('eclipse');
      await scene('defeat');assert(Math.abs(await audible('beacon')-60)<1);
      await scene('flight');await audible('lance');
      if(mode==='media'){
        await set({music:.5});await p.waitForTimeout(520);
        const active=()=>p.evaluate(()=>decks.filter(d=>!d.paused).map(d=>d.volume));
        assert.deepEqual(await active(),[.47]);
        await call('sfx','warn');await p.waitForTimeout(115);assert((await active())[0]<.3);
        await set({fx:0});await p.waitForTimeout(180);assert.deepEqual(await active(),[.47]);
        await p.evaluate(()=>{const d=decks.find(d=>!d.paused);d.currentTime=d.duration-1.1});
        await audible('intercept');assert.equal((await status()).loops,1);
        await scene('boss');await audible('leviathan');await set({music:0});
        assert.deepEqual(await active(),[]);assert.equal(await p.evaluate(()=>decks.length),2);
      }else{
        const count=requests.length;
        await p.evaluate(()=>{for(let i=0;i<120;i++){YiQiAudio.scene('boss');YiQiAudio.scene('hangar');YiQiAudio.scene('flight',0)}});
        await p.waitForTimeout(320);await audible('lance');assert.equal(requests.length,count);
        await scene('boss');await audible('leviathan');await p.waitForTimeout(840);
        checkMix(await p.evaluate(measureMix));assert.equal(new Set(requests).size,5);
      }
      assert.deepEqual(errors,[]);console.log('PASS independent',mode);await p.close();
    }
  }finally{await fs.rm(file,{force:true});await fs.rmdir(dir)}
}

(async()=>{
  const url=process.argv.slice(2).find(x=>/^https?:/.test(x)),server=url?null:serve(0);
  if(server)await once(server,'listening');
  let browser;
  try{
    const root=url||'http://127.0.0.1:'+server.address().port+'/';
    browser=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
    if(process.argv.includes('--audio-only')){
      assert(!url,'--audio-only uses the local source tree');
      await independent(browser,root);return;
    }
    const p=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[],tracks=new Map(),sampled=new Set();
    p.setDefaultTimeout(22000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{
      if(r.status()>=400)errors.push([r.status(),r.url()]);
      if(r.url().endsWith('.mp3'))tracks.set(r.url().split('/').pop(),r.status())
    });
    const click=(op,id)=>p.locator('[data-do="'+op+'"]'+(id===undefined?'':'[data-id="'+id+'"]')).filter({visible:true}).last().click();
    const key=k=>p.keyboard.press(k);
    const snap=()=>p.evaluate(()=>YiQiFlight.snapshot());
    const audio=()=>p.evaluate(()=>YiQiAudio.status());
    async function check(track){
      await p.waitForFunction(wanted=>{
        const a=YiQiAudio.status();
        return a.playing&&a.engine==='buffer'&&a.track===wanted&&a.target===wanted&&a.currentTime>.85&&a.musicRms>.00015
      },track,{timeout:50000});
      const a=await audio();await p.waitForTimeout(170);const b=await audio();
      assert.equal(a.track,track);assert(a.duration>70&&a.duration<105);assert.equal(a.error,'');
      assert.equal(b.track,track);assert(b.currentTime>a.currentTime);assert(b.rms>0&&b.musicRms>0);
      sampled.add(track);
      console.log(track,a.scene,'duration',a.duration.toFixed(2),'position',b.currentTime.toFixed(2),'music RMS',b.musicRms.toFixed(6))
    }
    async function pause(){
      for(let i=0;i<9;i++){
        const f=await snap();
        if(f.screen==='pause')return;
        if(f.screen==='upgrade')await click('choose',f.offer[0]);
        else{assert.equal(f.screen,'battle');await key('p')}
      }
      assert.fail('could not pause')
    }
    await p.goto(root,{timeout:60000});
    assert(!(await audio()).unlocked);
    await click('settings');await click('difficulty','story');await click('density','low');
    await check('beacon');await key('m');await p.waitForTimeout(350);
    assert.equal((await audio()).rms,0);await key('m');await check('beacon');
    await click('back');await click('hangar');await click('weapon',1);await click('back');
    for(const [sector,track] of [[0,'intercept'],[1,'eclipse'],[2,'lance']]){
      await click('sim');await click('simMap');await click('sector',sector);await click('select',sector*6);
      await click('start');await check(track);await pause();
      await p.waitForTimeout(360);const halted=await audio();
      assert(halted.paused);assert.equal(halted.rms,0);
      const t=(await snap()).t;await p.waitForTimeout(160);assert.equal((await snap()).t,t);
      await click('resumeGame');await check(track);await pause();await click('home')
    }
    await click('sim');await click('rule','boss');await click('start');
    if(!(await snap()).assist)await key('t');await key('3');
    const order=['fire','rate','wing','relay','armor','scope','critical','arc'];
    const until=Date.now()+145000;
    while(Date.now()<until&&!sampled.has('leviathan')){
      const f=await snap();
      if(f.audio.scene==='boss'){await check('leviathan');break}
      if(f.screen==='upgrade'){await click('choose',order.find(k=>f.offer.includes(k))||f.offer[0]);continue}
      assert.equal(f.screen,'battle');
      for(const k of ['r','c','e','q'])await key(k);
      await p.waitForTimeout(275)
    }
    assert.equal(sampled.size,5);assert.equal(tracks.size,5);
    for(const status of tracks.values())assert.equal(status,200);
    assert.deepEqual(errors,[]);console.log('PASS',root,(await snap()).version,Array.from(tracks))
  }finally{await browser?.close();server?.close();server?.closeAllConnections()}
})().catch(e=>{console.error(e);process.exitCode=1});
