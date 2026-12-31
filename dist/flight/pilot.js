/* YiQi flight deck – fixed simulation timestep, modal routing and controls. */
(() => {
  'use strict';
  const U=YiQiUI,S=YiQiSave,A=YiQiAudio,{$}=U,{missions,rules}=YiQiCampaign;
  const display=new YiQiDisplay($('view'),$('radar'),()=>S.data.settings);
  const settings=()=>S.data.settings,canFly=()=>g&&!route&&['battle','jump'].includes(g.flight);
  const keys=new Set(),dt=1/60;
  let g=null,route=null,history=[],pick={id:0,index:0,practice:false,sector:0};
  let resultMark=null,report=null,prev='',joy=null,last=0,acc=0,hudTimer=0,checkpoint=0,uiTime=0,frames=0,fps=60;
  let pending=null,simStart=0,stageID='',autoTimer=0,draftTime=0,smooth=0,warning='';
  const flyKey={KeyR:'scan',KeyQ:'pulse',KeyE:'shield',Space:'dash',KeyC:'drone'};
  const moves=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
  const powers=Object.keys(YiQiCore.power);
  function clearInput(){
    keys.clear();joy=null;$('joy').hidden=true;acc=0;
  }
  function resize(){
    if(!g)return;
    const el=$('field'),w=el.clientWidth,h=el.clientHeight,v=$('space');
    if(w<1||h<1)return;
    const portrait=w<h*.97,ratio=portrait?3/5:5/3;
    const wide=Math.round(Math.min(w,h*ratio)),margin=(w-wide)/2;
    el.classList.toggle('vertical',portrait);
    el.classList.toggle('rails',margin>=104&&h>490&&getComputedStyle($('left')).flexDirection==='row');
    el.style.setProperty('--margin',Math.floor(margin)+'px');
    v.style.width=wide+'px';
    v.style.height=Math.round(Math.min(h,w/ratio))+'px';
    if(settings().density!=='auto')display.slow=settings().density==='low';
    display.resize();display.draw(g,0)
  }
  function event(e){
    if(e.type==='sound'){A.sfx(e.name,e.pan);return}
    display.event(e)
  }
  function store(){
    if(!g||g.flight==='victory'||g.flight==='defeat')return;
    S.suspend(g);checkpoint=g.t;storageNote();
  }
  function storageNote(){
    if(S.warning&&S.warning!==warning)U.toast(S.warning);
    warning=S.warning
  }
  const slotFor=(id,practice)=>practice?true:missions[id].voyage?'voyage':false;
  const finished=()=>g&&['defeat','victory'].includes(g.flight);
  const changed=()=>g&&(finished()?S.mark(slotFor(g.mission.id,g.practice))!==resultMark:S.outdated(g));
  function conflict(){
    clearTimeout(autoTimer);show('conflict',true)
  }
  function refresh(){
    if(S.refresh()){
      A.set(settings());U.sync();
      if(g&&!finished()&&changed())conflict();
      else if((!g||finished())&&!pending)render(true)
    }
    storageNote()
  }
  function music(){
    const scene=!g?'hangar':['victory','defeat'].includes(g.flight)?g.flight:g.bossSent?'boss':'flight';
    A.scene(scene,g?.mission.sector||0);
    A.pause(!!g&&['battle','jump'].includes(g.flight)&&!!route)
  }
  function render(keep=false){
    // Another tab may have imported an earlier save while a nested dialog was open.
    if(route==='entry'&&!S.data.records[pick.id]){back();return}
    if(route==='brief'&&!pick.practice&&!missions[pick.id].voyage&&pick.id>S.unlocked()){
      home();U.toast('存档已变更，请从当前星图选择任务');return
    }
    const top=keep?$('panel').scrollTop:0;
    const focus=keep&&document.activeElement.matches('#panel button:focus-visible')?document.activeElement.dataset:null;
    const p=pick;
    YiQiAtlas.close();
    $('panel').dataset.view=route==='end'?g.flight:route||'flight';
    switch(route){
      case 'map':YiQiAtlas.open(p);break;
      case 'sim':U.sim();break;
      case 'brief':U.briefing(p.id,p.practice,p.index,p.drill);A.prime(p.sector);break;
      case 'hangar':U.hangar();break;
      case 'yard':U.yard(p.paint);break;
      case 'logbook':U.logbook(p.sector);break;
      case 'entry':U.entry(p.id);break;
      case 'settings':U.settings(!!g);break;
      case 'systems':U.controls(g);break;
      case 'help':U.help(g);break;
      case 'tactics':U.tactics(g);break;
      case 'pause':U.pause(g);break;
      case 'conflict':U.dialog('<div class="caption">飞行暂停</div><h2>航段已在其他页面更新</h2><p class="mt">为保护较新的进度，这一页已停止自动保存。回到主界面可从最新存档继续。</p><div class="actions"><button class="primary" data-do="home">回到主界面</button></div>','narrow');break;
      case 'upgrade':U.upgrade(g);break;
      case 'transit':U.transit(g);break;
      case 'end':U.end(g,report);break;
      case 'retryAsk':U.confirm('重新出发','重开会丢弃本次任务的航段和局内强化。保留任务记录与常驻改装。','retry','重开任务');break;
      case 'importAsk':U.confirm('导入存档','这会替换本浏览器的战役、自由航程、演练、改装、涂装、日志与设置。导入失败时保留原数据。','importOK','导入');break;
      case 'refundAsk':U.confirm('重置改装','常驻改装已用的 '+S.invested+' 点将全部返还。已兑换的涂装和当前航段保持不变。','refundOK','返还');break;
      default:if(g){U.close();U.sync();U.hud(g)}else U.home()
    }
    if(keep)$('panel').scrollTop=top;
    if(focus){
      const node=[...$('panel').querySelectorAll('button:enabled')].find(b=>b.dataset.do===focus.do&&b.dataset.id===focus.id);
      node?.focus({preventScroll:true})
    }
    music();storageNote()
  }
  function show(next,root=false,selection){
    clearInput();
    if(root)history=[];else if(route!==next)history.push({route,pick:{...pick}});
    if(selection)pick=selection;
    if(next==='upgrade')draftTime=performance.now();
    route=next;render()
  }
  function back(){
    if(!route){if(g)pause();return}
    if(['upgrade','transit','end','conflict'].includes(route))return;
    if(route==='importAsk')pending=null;
    const step=history.pop();route=step?.route||null;if(step)pick=step.pick;
    if(!route&&g&&!['battle','jump'].includes(g.flight)){prev='';state();return}
    clearInput();render()
  }
  function home(){
    store();g=null;report=null;prev='';stageID='';pending=null;clearTimeout(autoTimer);show(null,true)
  }
  function selectTarget(id){
    g.lock(id);display.draw(g,0);U.hud(g)
  }
  function pause(){
    if(!canFly())return;
    store();show('pause',true)
  }
  function resumeGame(){
    if(!g||!['battle','jump'].includes(g.flight))return;
    if(S.outdated(g)){show('conflict',true);return}
    show(null,true);last=0;
  }
  function state(){
    if(!g)return;
    const phase=g.flight;
    if(phase===prev)return;
    prev=phase;clearTimeout(autoTimer);
    if(phase==='battle'||phase==='jump'){
      if(phase==='battle'&&stageID!==g.mission.id+'/'+g.index){
        stageID=g.mission.id+'/'+g.index;display.reset();U.stage(g);resize();
      }
      if(route)show(null,true);
      music();store();return
    }
    clearInput();U.hud(g);
    if(finished()){
      S.refresh();
      if(S.outdated(g)){conflict();return}
      const slot=slotFor(g.mission.id,g.practice);
      if(phase==='victory')report=S.seal(g);else S.clear(slot,g);
      resultMark=S.mark(slot);show('end',true)
    }else{
      store();show(phase,true);
      if(phase==='transit'&&settings().autoJump&&!g.mission.voyage){
        autoTimer=setTimeout(()=>{if(route==='transit'&&!document.hidden)act('jump')},1800)
      }
    }
  }
  function enter(game,start=0){
    YiQiAtlas.close();
    g=game;report=null;resultMark=null;simStart=start;route=null;history=[];prev='';stageID='';last=acc=0;uiTime=0;clearInput();
    $('home').hidden=true;$('bridge').hidden=false;U.close();display.reset();U.sync();
    if(g.flight!=='battle'){U.stage(g);resize()}
    state();music()
  }
  function start(id,practice,index=0,difficulty=settings().difficulty,variant=settings().variant,drill=false){
    if(!missions[id]||!missions[id].stages[index]||!practice&&index!==0)return;
    S.refresh();
    // A retry creates a new Flight instance, so check the old owner before replacing it.
    if((route==='brief'?pick.mark!==S.mark(slotFor(id,practice)):changed())||
      !practice&&!missions[id].voyage&&id>S.unlocked()){conflict();return}
    const next=new YiQiCore.Flight({id,practice,difficulty,variant,tech:S.data.tech,assist:settings().assist,drill},event);
    next.p.throttle=settings().throttle;next.p.power=settings().mode;
    if(index){
      if(next.mission.voyage)for(const j of [1,5])if(index>j)next.route[j]=0;
      next.index=index;next.initStage()
    }
    next.simStart=index;
    enter(next,index);
  }
  function load(practice){
    const game=S.resume(practice,event);
    if(!game){home();U.toast('航段无法恢复，请从星图重新出发');return}
    game.p.throttle=settings().throttle;game.p.assist=settings().assist;
    enter(game,game.simStart||0)
  }
  function brief(id,practice,index=0,root=false){
    S.refresh();
    show('brief',root,{id,practice,index,sector:missions[id].sector,voyage:!!missions[id].voyage,mark:S.mark(slotFor(id,practice))})
  }
  function toggleFull(){
    try{
      const el=document.documentElement;
      const op=document.fullscreenElement?document.exitFullscreen():el.requestFullscreen?.();
      if(!op)U.toast('当前浏览器不支持网页全屏');
      else op.catch(()=>U.toast('浏览器未允许全屏，可使用系统全屏功能'))
    }catch{U.toast('当前浏览器不支持网页全屏')}
  }
  function setting(k,v){
    if(!Object.hasOwn(settings(),k))return;
    settings()[k]=v;S.save();A.set(settings());U.sync();storageNote();
    if(g){
      if(k==='throttle'||k==='assist')g.p[k]=v;
      if(k==='density')resize();
      U.hud(g)
    }
  }
  function act(type,id=''){
    const n=Number(id);
    switch(type){
      case 'play':{
        const slot=S.summary(false);
        if(slot)load(false);else brief(S.unlocked(),false);
        break
      }
      case 'home':home();break;
      case 'back':back();break;
      case 'map':case 'simMap':case 'voyages':case 'simVoyages':{
        const practice=type==='simMap'||type==='simVoyages',voyage=type==='voyages'||type==='simVoyages';
        const slot=S.summary(practice?true:voyage?'voyage':false);
        const ix=slot&&!!missions[slot.id].voyage===voyage?slot.id:voyage?72:practice?0:S.unlocked();
        // Returning directly from simulator navigation replaces that detour.
        if(route==='map'&&pick.practice&&!practice&&history.at(-1)?.route==='sim'){
          history.pop();
          if(history.at(-1)?.route==='map')history.pop();
        }
        const sector=route==='map'||route==='logbook'?pick.sector:missions[ix].sector;
        const view=route==='map'?{local:pick.local,camera:pick.local?null:pick.camera,overview:pick.overview}:{};
        show('map',false,{id:ix,sector,index:0,practice,voyage,...view});break
      }
      case 'sector':
        if(!pick.local)pick.overview=pick.camera;
        pick.sector=n;pick.local=true;pick.camera=null;render();break;
      case 'galaxy':pick.local=false;pick.camera=pick.overview;render();break;
      case 'select':
        if(!missions[n]||!pick.practice&&!missions[n].voyage&&n>S.unlocked())break;
        pick.id=n;brief(n,pick.practice);break;
      case 'rule':{
        const m=missions.find(m=>m.rule===id);
        if(m)brief(m.id,true,id==='boss'?m.stages.length-1:0);
        break
      }
      case 'startAt':pick.index=n;render(true);break;
      case 'drill':pick.drill=!pick.drill;render(true);break;
      case 'start':start(pick.id,pick.practice,pick.index,undefined,undefined,pick.drill);break;
      case 'resume':load(id==='voyage'?'voyage':!!n);break;
      case 'resumeGame':resumeGame();break;
      case 'next':{
        S.refresh();if(changed()){conflict();break}
        const ix=g.mission.id+1;home();brief(ix,false);break
      }
      case 'retry':start(g.mission.id,g.practice,simStart,g.difficulty,g.variant,g.drill);break;
      case 'pause':pause();break;
      case 'tactics':case 'sim':case 'help':case 'settings':case 'hangar':case 'retryAsk':case 'systems':
        if(canFly()){store();history=[]}
        show(type);break;
      case 'yard':show('yard',false,{...pick,paint:id!==''?n:S.data.paint.active});break;
      case 'previewPaint':{
        if(!YiQiHulls.liveries[n])return;
        pick.paint=n;render();break
      }
      case 'equipPaint':{
        const owned=S.finish(n).owned;
        if(S.equip(n)){
          A.sfx(owned?'click':'level');YiQiHulls.prewarm(['pilot'],{variant:settings().variant,livery:n});
          U.toast(YiQiHulls.liveries[n].name+' · 已装配')
        }
        render(true);break
      }
      case 'logbook':show('logbook',false,{...pick,sector:id!==''?n:missions[S.unlocked()].sector});break;
      case 'logSector':pick.sector=n;render(true);break;
      case 'entry':if(S.data.records[n])show('entry',false,{...pick,id:n});break;
      case 'replayEntry':if(S.data.records[n])brief(n,false);break;
      case 'weapon':setting('variant',n);render(true);break;
      case 'buy':if(S.buy(id)){A.sfx('level');render(true)}break;
      case 'refund':show('refundAsk');break;
      case 'refundOK':S.refund();back();break;
      case 'difficulty':case 'density':setting(type,id);render(true);break;
      case 'assist':setting('assist',!g.p.assist);g.notice(g.p.assist?'辅助驾驶开启 · 手动优先':'手动驾驶');break;
      case 'pilotPower':
        if(g&&(canFly()||route==='systems')){g.pilotPower(id);setting('mode',id);if(route)render(true)}
        break;
      case 'lock':if(g&&(canFly()||route==='systems')){selectTarget();if(route)resumeGame()}break;
      case 'cast':if(canFly()){g.cast(id);U.hud(g);state()}break;
      case 'choose':if(route==='upgrade'&&g.choose(id)){state();U.hud(g)}break;
      case 'reroll':if(route==='upgrade'&&g.reroll()){store();render()}break;
      case 'decide':
        if(route==='transit'&&g.decide(n)){store();render()}
        break;
      case 'jump':if(route==='transit'&&g.jump())state();break;
      case 'mute':setting('mute',!settings().mute);U.toast(settings().mute?'已静音':'声音已开启');break;
      case 'fullscreen':toggleFull();break;
      case 'export':{
        store();const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([S.dump()],{type:'application/json'}));
        a.download='YiQi-flight-'+new Date().toISOString().slice(0,10)+'.json';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),1500);break
      }
      case 'import':$('file').value='';$('file').click();break;
      case 'importOK':
        try{S.importSave(pending);pending=null;A.set(settings());home();U.toast('存档已导入')}
        catch{pending=null;back();U.toast(S.volatile&&S.warning?S.warning:'导入失败，原存档已保留。请检查文件与版本。')}
        break;
    }
  }
  $('file').addEventListener('change',async()=>{
    const file=$('file').files[0];if(!file)return;
    if(file.size>2000000){U.toast('存档文件过大');return}
    try{pending=await file.text();if(route==='settings')show('importAsk')}
    catch{U.toast('无法读取文件')}
  });
  document.addEventListener('click',ev=>{
    const el=ev.target.closest('[data-do]');if(!el||el.disabled||el.getAttribute('aria-disabled')==='true'||!el.isConnected)return;
    const type=el.dataset.do;if(type==='cast'&&ev.detail!==0)return;
    A.unlock();
    if(!['mute','cast','choose','jump','pause','pilotPower','lock'].includes(type))A.sfx('click');
    act(type,el.dataset.id)
  });
  $('skills').addEventListener('pointerdown',e=>{
    const btn=e.target.closest('[data-do=cast]');if(!btn||e.button!==0)return;
    e.preventDefault();A.unlock();act('cast',btn.dataset.id)
  });
  document.addEventListener('input',e=>{
    const el=e.target,k=el.dataset.setting;if(!k)return;
    A.unlock();setting(k,el.type==='checkbox'?el.checked:Number(el.value)/(k==='throttle'?1:100));
    if(k==='fx')A.sfx('click')
  });
  function direction(){
    const has=(a,b)=>Number(keys.has(a)||keys.has(b));
    const x=has('KeyD','ArrowRight')-has('KeyA','ArrowLeft')+(joy?.dx||0);
    const y=has('KeyS','ArrowDown')-has('KeyW','ArrowUp')+(joy?.dy||0);
    return display.portrait?{x:y,y:-x}:{x,y}
  }
  const canvas=$('view');
  canvas.addEventListener('pointerdown',e=>{
    if(!canFly()||joy||e.button!==0)return;
    e.preventDefault();A.unlock();canvas.setPointerCapture(e.pointerId);
    const b=canvas.getBoundingClientRect(),stick=$('joy');
    joy={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,moved:false};
    stick.style.left=(e.clientX-b.left)+'px';stick.style.top=(e.clientY-b.top)+'px';
    stick.firstElementChild.style.transform='none';stick.hidden=false
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerId!==joy?.id)return;
    const dx=e.clientX-joy.x,dy=e.clientY-joy.y,d=Math.hypot(dx,dy),mag=Math.max(d,37);
    if(d>6)joy.moved=true;
    joy.dx=d>4?dx/mag:0;joy.dy=d>4?dy/mag:0;
    $('joy').firstElementChild.style.transform='translate('+joy.dx*33+'px,'+joy.dy*33+'px)'
  });
  function release(e){
    if(e.pointerId!==joy?.id)return;
    if(e.type==='pointerup'&&!joy.moved&&canFly()){
      const point=display.point(e.clientX,e.clientY);
      const near=g.enemies.filter(f=>!f.invulnerable&&YiQiCore.distance(f,point)<f.r+28).sort((a,b)=>YiQiCore.distance(a,point)-YiQiCore.distance(b,point))[0];
      if(near)selectTarget(near.id)
    }
    joy=null;$('joy').hidden=true
  }
  for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,release);

  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    const k=e.code;
    if(k==='Tab'&&route){
      const list=[...$('panel').querySelectorAll('button:enabled,a,input')].filter(el=>el.getClientRects().length);
      if(!list.length)return;
      if(e.shiftKey&&[list[0],$('panel')].includes(e.target)){e.preventDefault();list.at(-1).focus()}
      else if(!e.shiftKey&&e.target===list.at(-1)){e.preventDefault();list[0].focus()}
      return
    }
    if(k==='Escape'||k==='KeyP'){
      if(!e.repeat){e.preventDefault();A.unlock();back()}return
    }
    if(e.target.matches('input')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(k)&&(route||e.target.matches(':focus-visible')&&k!=='Space'))return;
    if(canFly()&&moves.includes(k)){e.preventDefault();keys.add(k);return}
    if(e.repeat)return;
    if(e.target.closest('button,a')&&['Enter','Space'].includes(k)&&(!g||route))return;
    A.unlock();
    const key=+k.replace(/^Digit/,'');
    if(k==='KeyF')act('fullscreen');
    else if(k==='KeyM')act('mute');
    else if(k==='Enter'&&route==='transit')act('jump');
    else if(k==='Enter'&&route==='brief'){
      const key=slotFor(pick.id,pick.practice),slot=S.summary(key);
      if(pick.mark!==S.mark(key))conflict();
      else if(!slot)act('start');
      else if(slot.id===pick.id)load(key);
      else U.toast('已有未完成航段，请点「重新出发」确认替换');
    }
    else if(k==='Enter'&&route==='pause')resumeGame();
    else if(k==='Enter'&&!g&&!route)act('play');
    else if(route==='upgrade'&&key>=1&&key<=3){
      if(performance.now()-draftTime>=260)act('choose',g.offer[key-1])
    }
    else if(!canFly())return;
    else if(flyKey[k])act('cast',flyKey[k]);
    else if(k==='KeyH')act('tactics');
    else if(k==='KeyT')act('assist');
    else if(k==='KeyL')act('lock');
    else if(key>=1&&key<=4)act('pilotPower',powers[key-1]);
    else return;
    e.preventDefault()
  });
  document.addEventListener('keyup',e=>keys.delete(e.code));
  function suspend(){
    clearInput();if(canFly())pause();else if(g&&!['pause','tactics','help','systems','settings','retryAsk','end'].includes(route))store();last=0;clearTimeout(autoTimer)
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else last=0});
  window.addEventListener('pagehide',suspend);
  window.addEventListener('pageshow',refresh);
  window.addEventListener('focus',refresh);
  window.addEventListener('storage',e=>{if(e.key==='yiqi.beacon.state'||e.key===null)refresh()});
  window.addEventListener('blur',suspend);
  window.addEventListener('resize',()=>{clearInput();resize()});
  const observer=new ResizeObserver(()=>resize());observer.observe($('field'));
  function frame(now){
    const elapsed=last?Math.min(.12,(now-last)/1000):0;last=now;
    if(canFly()&&!document.hidden){
      const input=direction();
      acc+=elapsed;
      while(acc>=dt&&canFly()){
        acc-=dt;
        g.tick(dt,input);state()
      }
      const refresh=now>=hudTimer||display.locked!==g.p.lock;
      display.draw(g,elapsed,refresh);
      if(refresh){
        U.hud(g);music();hudTimer=now+(display.slow?97:62)
      }else{
        if(g.p.lock)U.tracking(g);
        if(g.bossSent)U.charge(g,g.boss);
      }
      if(g.t-checkpoint>=4)store();
      if(!uiTime){uiTime=now;frames=0}
      frames++;
      if(now-uiTime>1400){
        fps=Math.round(1000*frames/(now-uiTime));uiTime=now;frames=0;
        if(settings().density==='auto'){
          const before=display.slow;
          // Separate thresholds and three good samples prevent constant quality switches.
          if(fps<39){display.slow=true;smooth=0}
          else if(fps>53){if(++smooth>=3)display.slow=false}
          else smooth=0;
          if(display.slow!==before)resize()
        }else smooth=0
      }
    }else uiTime=0;
    requestAnimationFrame(frame)
  }
  function snapshot(){
    return {version:$('version').textContent,screen:route||(!g?'home':g.flight),fps,slow:display.slow,portrait:display.portrait,slot:g?(g.practice?'sim':g.mission.voyage?'voyage':'flight'):pick.practice?'sim':pick.voyage?'voyage':'flight',
      ...(g?{id:g.mission.id,practice:g.practice,drill:g.drill,route:g.route,fork:g.fork,maneuvers:g.maneuvers,stage:g.index,rule:g.rule,flight:g.flight,t:g.t,health:g.p.hp,shield:g.p.shield,energy:g.p.energy,x:g.p.x,y:g.p.y,
        power:g.p.power,assist:g.p.assist,throttle:g.p.throttle,variant:g.variant,level:g.level,score:g.score,
        kills:g.totalKills,foes:g.enemies.length,ammo:g.ordnance.length,objective:g.objective,hint:g.hint,threats:g.threats.length,offer:g.offer,up:g.up,
        boss:g.boss?.kind,stats:g.stats}:{}),
      profile:{bank:S.data.bank,next:S.unlocked(),volatile:S.volatile,paint:S.data.paint.active},audio:A.status()}
  }
  globalThis.YiQiFlight=Object.freeze({snapshot:()=>JSON.parse(JSON.stringify(snapshot()))});
  A.set(settings());home();YiQiHulls.prewarm();requestAnimationFrame(frame)
})();
