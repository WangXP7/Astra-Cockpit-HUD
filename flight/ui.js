/* Cockpit UI. The simulation never reads from the DOM. */
(() => {
  'use strict';
  const {guns,upgrades,skills,power,modes,masters,clamp}=YiQiCore;
  const {missions,sectors,rules}=YiQiCampaign,S=YiQiSave;
  const $=id=>document.getElementById(id);
  const set=(id,v)=>{const el=$(id);if(el.textContent!==String(v))el.textContent=v};
  const fmt=(n,d=2)=>String(Math.max(0,Math.floor(n))).padStart(d,'0');
  const time=n=>fmt(n/60)+':'+fmt(n%60);
  const esc=v=>String(v).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  const code=m=>fmt(m.sector+1)+' · '+(m.voyage?'V'+(m.slot-5):fmt(m.slot+1));
  const icons={
    launch:'M5 3 21 12 5 21 8 12ZM8 12H20',
    arrow:'M3 12H21M14 5l7 7-7 7',
    map:'M3 17 7 8 16 5 21 13 14 20 3 17ZM7 8l7 12 2-15M3 17l13-12',
    ship:'M12 2 22 19 15 16 12 19 9 16 2 19 12 2ZM12 2V19M8 21H16',
    sim:'M12 2 21 7V17L12 22 3 17V7ZM3 7l9 5 9-5M12 12V22',
    manual:'M3 4H8L12 6 16 4H21V19H16L12 21 8 19H3ZM12 6V21',
    sound:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 4Q27 12 19 20',
    mute:'M3 9H7L12 5V19L7 15H3ZM16 9 22 15M22 9 16 15',
    settings:'M2 6H6M11 6H22M2 12H14M19 12H22M2 18H8M13 18H22M6 4H11V8H6ZM14 10H19V14H14ZM8 16H13V20H8Z',
    full:'M3 9V3H9M15 3H21V9M3 15V21H9M15 21H21V15',
    classic:'M3 5H21V18H3ZM9 21H15M12 18V21M6 13 9 10 12 13 16 8 18 10',
    pause:'M6 4H10V20H6ZM14 4H18V20H14Z',
    lock:'M2 9V3H8M16 3H22V9M2 15V21H8M16 21H22V15M12 7a5 5 0 1 1 0 10 5 5 0 1 1 0-10ZM12 11V13',
    pilot:'M3 19 12 3 21 19 12 15ZM12 15V21M2 8H6M18 8H22',
    scan:'M12 2a10 10 0 1 0 10 10M12 6a6 6 0 1 0 6 6M12 12 20 4M16 4H20V8M12 11v2',
    pulse:'M2 12H6L9 5 13 19 16 12H22M5 6Q12-2 19 6M5 18Q12 26 19 18',
    shield:'M12 2 21 5V11Q20 18 12 22 4 18 3 11V5ZM12 6 17 8V11Q16 15 12 17Z',
    dash:'M3 4 11 12 3 20H9L17 12 9 4ZM15 5 22 12 15 19',
    drone:'M12 2 17 10 12 14 7 10ZM6 12 10 18 6 21 2 18ZM18 12 22 18 18 21 14 18Z',
    power:'M14 2 4 14H11L10 22 20 9H13Z',
    attack:'M4 20 9 12 12 15 4 20ZM9 12 17 3 22 2 21 7 12 15M12 9 16 13M7 10 14 17',
    x:'M5 5 19 19M5 19 19 5', back:'M21 12H3M10 5 3 12 10 19',
    replay:'M4 4V10H10M4 10Q11-4 20 8 25 19 13 21 5 21 4 15',
    save:'M4 3H17L21 7V21H4ZM8 3V9H16V3M8 21V14H17V21',
    home:'M2 11 12 3 22 11M5 9V21H19V9M10 21V14H14V21',
    check:'M3 12 9 18 21 5', star:'M12 2 15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9Z',
    field:'M12 2 22 8 22 16 12 22 2 16 2 8ZM2 8 12 14 22 8M12 14V22',
    warning:'M12 2 23 21H1ZM12 9V14M12 17V18'
  };
  const icon=k=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(icons[k]||icons.field)+'"/></svg>';
  document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
  const btn=(doit,label,cls='',k='',id='',disabled=false,title='')=>'<button data-do="'+doit+'" class="'+cls+'" data-id="'+esc(id)+'" '+(disabled?'disabled':'')+(title?' title="'+esc(title)+'"':'')+'>'+(k?icon(k):'')+label+'</button>';
  const primary=(action,label,k='arrow',id='')=>btn(action,label,'primary',k,id);
  const actions=(...a)=>'<div class="actions">'+a.join('')+'</div>';
  const strip=(...a)=>'<div class="strip">'+a.join('')+'</div>';
  const stars=n=>'<span class="star">'+'★'.repeat(n)+'☆'.repeat(3-n)+'</span>';
  const stat=(k,v)=>'<div><small>'+k+'</small><b>'+v+'</b></div>';
  const stats=(...a)=>'<div class="stats">'+a.map(([k,v])=>stat(k,v)).join('')+'</div>';
  const head=(title,small,close='back')=>'<div class="head"><div><div class="caption">'+small+'</div><h2>'+title+'</h2></div>'+(close?'<button class="x" data-do="'+close+'" aria-label="返回">'+icon('x')+'</button>':'')+'</div>';
  const setBar=(el,x)=>{const s='scaleX('+clamp(x||0,0,1).toFixed(4)+')';if(el.style.transform!==s)el.style.transform=s};
  const textSetting=(k,v)=>k==='throttle'?Math.round(v)+'%':Math.round(v*100)+'%';
  const range=(key,label)=>'<label class="setting">'+label+'<input type="range" min="0" max="100" data-setting="'+key+'"><output id="out-'+key+'"></output></label>';
  const toggle=(k,name)=>'<label class="toggle">'+name+'<input type="checkbox" data-setting="'+k+'"></label>';
  const choices=(action,keys,current)=>Object.entries(keys).map(([k,v])=>btn(action,v,k===current?'active':'','',k)).join('');
  const difficulties=()=>strip('<b>难度</b>',choices('difficulty',{story:'探索',normal:'标准',ace:'王牌'},S.data.settings.difficulty));
  const tags=g=>'<div class="tags">'+Object.entries(g.up).filter(([k])=>Object.hasOwn(upgrades,k)).map(([k,n])=>'<span>'+upgrades[k][0]+' × '+esc(n)+'</span>').join('')+'</div>';
  const techniques=[
    ['disarm','静默拆雷','pulse','扫雷时先扫描，再用脉冲击毁标记中的水雷，避免殉爆。'],
    ['uplink','屏障中继','shield','接管时在敌机尚未清空的通讯圈内开屏障，接管加快 65%。每圈计一次。'],
    ['supply','支援维修','shield','改为护盾配电，在受损友舰 226 米内开屏障，最多修复 32 点。'],
    ['slip','借道加速','dash','用巡航配电过门，或相移穿门。相移冷却清零，恢复 12 能量。'],
    ['recycle','拆解补盾','scan','在扫描标记生效时回收残骸，每件最多补 11 护盾。']
  ];
  const drill={
    hunt:['先找炮艇','点按远程炮艇锁定。等敌机靠近时扫描，接脉冲清弹、击退并连锁。'],
    escort:['跟上货轮','守在船身侧前方，拦下两翼来敌。消灭敌机可以缩短护航航程。','supply'],
    defense:['守住空间站','优先消灭靠近空间站的敌机。用屏障保护附近的友军。','supply'],
    survey:['入圈再扫描','沿虚线飞到亮起的信标。进入圈内，扫描键亮起时按下。拦截编队出现后，穿过金色中继环可少打几架。'],
    salvage:['贴近残骸','靠近亮起的残骸即可回收。最后一件入舱后，进入撤离环。','recycle'],
    intercept:['守住红线','先拦最接近警戒线的突防艇。失去目标时开扫描或靠近，解除隐蔽。'],
    mines:['制止殉爆','用扫描定位隐雷。红圈出现时立刻离开爆炸范围。','disarm'],
    capture:['守在通讯圈内','飞进标有「进入节点」的紫色通讯圈，停留至读条完成。清场可进一步加快接管。','uplink'],
    rescue:['优先低氧舱','看剩余供氧时间，先贴近最紧急的救生舱。扫描可给每个救生舱补氧一次，增加 6 秒。'],
    convoy:['依次穿门','跟随虚线，先穿过亮起的航门。观察下一个方向再调整推力。','slip'],
    siege:['先拆锚点','沿紫色联线找到护盾锚。点按锚点集火。护盾瓦解后再击毁旗舰。'],
    boss:['切断联结','先消灭前锋。转阶段时点按紫色联结末端的部件，摧毁后再集火核心。为红色预警留一次相移。']
  };
  function coaching(g){
    const p=g.p,o=g.obj,k=g.rule,near=q=>q&&YiQiCore.distance(p,q)<=q.r;
    if(o.finished||g.flight!=='battle')return '';
    let cue='';
    if(k==='survey'&&!o.lock&&near(o.points[0]))cue='scan';
    else if(o.ally&&p.barrier<=0&&YiQiCore.distance(p,o.ally)<226&&(o.ally.hp<o.ally.max||g.ordnance.length>0))cue='shield';
    else if(k==='capture'&&!g.cleared&&near(o.points[0])&&!p.barrier)cue='shield';
    else if(k==='mines'&&g.enemies.some(e=>e.task==='ordnance'&&YiQiCore.distance(p,e)<270+65*(g.up.arc||0)))cue=g.scanLeft?'pulse':'scan';
    else if(k==='rescue'&&o.points.some(q=>q.air<9&&!q.support))cue='scan';
    else if(k==='salvage'&&!g.scanLeft&&!o.exiting&&o.points.some(q=>YiQiCore.distance(p,q)<165))cue='scan';
    else if(k==='intercept'&&g.enemies.some(e=>e.invulnerable&&e.task==='runner'))cue='scan';
    else if(g.mission.id===0&&g.index===0&&g.time>1.75&&p.cool.scan===0&&!g.stats.casts.scan)cue='scan';
    else if(g.mission.id===0&&g.scanLeft&&!g.stats.casts.pulse&&g.enemies.some(e=>YiQiCore.distance(e,p)<270))cue='pulse';
    return cue&&p.cool[cue]<=.001&&p.energy>=skills[cue].cost?cue:''
  }
  function tactics(g){
    const [title,tip,tech]=drill[g.rule],info=techniques.find(x=>x[0]===tech),cue=coaching(g);
    const weather=YiQiWeather.names[g.stage.hazard];
    dialog(head(rules[g.rule].name+' · '+title,'战术指引  /  '+g.mission.title+'  /  已暂停')+
      '<p class="tone">'+esc(g.hint.title)+' · '+esc(g.hint.detail)+'</p><div class="hint">'+tip+'</div>'+
      (cue?'<p class="green">'+icon(cue)+' 当前可用 · '+skills[cue].name+' ['+skills[cue].key+']</p>':'')+
      (info?'<p class="mt"><strong>'+info[1]+' · +160</strong>　'+info[3]+'</p>':'')+
      '<p class="mt"><span class="warm">'+weather[0]+'</span>　'+weather[1]+'</p>'+
      '<p class="mt">拖动或按方向键移动。主炮自动开火，点按敌舰锁定。金色边角标出此刻适用的技能。</p>'+
      actions(btn('systems','配电','','power'),btn('help','手册','','manual'),primary('resumeGame','继续飞行','launch')))
  }
  function skillInfo(g,k){
    const s=skills[k];if(!g)return s.tip;
    const u=g.up;
    if(k==='scan')return '全场标记 '+ +(4+1.5*(u.scope||0)+.3*g.tech.lens).toFixed(1)+' 秒，易伤 '+(30+24*(u.shatter||0))+'%，入圈扫描校准信标。';
    if(k==='pulse')return '击退 '+(270+65*(u.arc||0))+' 米内敌机，清弹并对标记敌机连锁。';
    if(k==='shield')return '拦截伤害 '+ +(2.6+.7*(u.wall||0)).toFixed(1)+' 秒，保护附近友军，格挡时补充护盾。';
    if(k==='drone')return '呼叫 '+(1+(u.wing||0))+' 架僚机协同射击 '+(10+2*(u.wing||0)+.5*g.tech.wing)+' 秒，优先追击锁定目标。';
    return s.tip
  }
  function ship(el,variant,angle=0,livery=S.data.paint.active){
    const c=el.getContext('2d');c.clearRect(0,0,el.width,el.height);
    YiQiHulls.draw(c,'pilot',el.width/2,el.height*.46,el.height*.79,angle,2,{variant,livery,thrust:.43})
  }
  function dialog(markup,size=''){
    const panel=$('panel');
    $('layer').hidden=false;
    $('home').inert=$('bridge').inert=true;
    panel.className=size;panel.innerHTML=markup;panel.scrollTop=0;
    panel.setAttribute('aria-label',panel.querySelector('h2')?.textContent||'驾驶舱面板');
    panel.focus({preventScroll:true});
    sync();
    panel.querySelectorAll('[data-ship]').forEach(el=>ship(el,Number(el.dataset.ship),.62));
  }
  function close(){
    $('layer').hidden=true;$('panel').innerHTML='';$('home').inert=$('bridge').inert=false
  }
  function sync(){
    const s=S.data.settings;
    document.documentElement.classList.toggle('reduced',s.reduced);
    for(const el of document.querySelectorAll('[data-setting]')){
      const k=el.dataset.setting;
      if(el.type==='checkbox')el.checked=s[k];
      else{
        el.value=Math.round(s[k]*(k==='throttle'?1:100));
        if($('out-'+k))set('out-'+k,textSetting(k,s[k]))
      }
    }
    for(const button of document.querySelectorAll('[data-do=mute]')){
      button.innerHTML=icon(s.mute?'mute':'sound');
      button.title=(s.mute?'开启声音':'静音')+' M';button.setAttribute('aria-label',button.title)
    }
  }
  let toastTimer;
  function toast(text){
    set('toast',text);$('toast').hidden=false;clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>$('toast').hidden=true,2400);
  }
  const vitals={shield:['护盾','#79dcff','shield','maxShield'],hp:['船体','#8defc2','ship','maxHp'],energy:['能量','#ffc076','power','maxEnergy']};
  $('vitals').innerHTML=Object.entries(vitals).map(([k,[name,color,i]])=>'<div class="reading" style="--tone:'+color+'"><span>'+icon(i)+name+'</span><b><span id="v-'+k+'"></span><small id="max-'+k+'"></small></b><span class="meter"><i id="m-'+k+'"></i></span></div>').join('');
  $('powers').innerHTML=Object.entries(power).map(([k,v],i)=>btn('pilotPower',v.name+'<kbd>'+(i+1)+'</kbd>','','',k,false,'引擎 / 护盾 / 武器 '+v.split.join(' / '))).join('');
  $('sidePowers').innerHTML=$('powers').innerHTML;
  const modeButtons=[...$('powers').children,...$('sidePowers').children];
  const radarCopy=$('sideRadar').getContext('2d');
  const tips=Object.values(skills);
  $('skills').innerHTML=Object.entries(skills).map(([k,v])=>'<button class="skill" id="sk-'+k+'" data-do="cast" data-id="'+k+'" style="--tone:'+v.color+'" aria-label="'+v.name+'" title="'+v.name+' · '+v.tip+'">'+icon(k)+'<b>'+v.name+'</b><small id="cd-'+k+'"></small><kbd>'+v.key+'</kbd><i></i></button>').join('');
  const skillBars=Object.fromEntries(Object.keys(skills).map(k=>[k,$('sk-'+k).querySelector('i')]));
  function home(){
    close();sync();$('home').hidden=false;$('bridge').hidden=true;
    const slot=S.summary(false),m=missions[slot?.id??S.unlocked()];
    set('playTitle',slot?'继续航行':S.data.records[m.id]?'重温终章':m.id?'下一任务':'开始战役');
    set('path',sectors[m.sector].name+'  /  '+m.title);
    set('playCode',code(m));set('progress',slot?'航段 '+(slot.index+1)+' / '+m.stages.length:fmt(missions.filter(r=>!r.voyage&&S.data.records[r.id]).length)+' / 72');
    const voyage=S.summary('voyage');
    set('voyageInfo',voyage?missions[voyage.id].title+' · '+(voyage.index+1)+'/10':fmt(missions.filter(r=>r.voyage&&S.data.records[r.id]).length)+' / 48');
    set('homeGun',guns[slot?.variant??S.data.settings.variant].name+(S.data.paint.active?' · '+YiQiHulls.liveries[S.data.paint.active].name:''));set('points',S.data.bank||'');
    set('stored',S.volatile?'临时 · 请导出':S.warning?'存档提示':'本地存档');
    $('stored').title=S.warning||'进度自动保存在此浏览器';
  }
  function stage(g){
    const m=g.mission;
    set('sector',(g.practice?'演练 · ':m.voyage?'自由 · ':'')+g.sector.name);
    set('title',m.title);set('stage',(g.drill?'单段 ':'航段 ')+fmt(g.index+1)+' / '+fmt(m.stages.length));
    $('steps').innerHTML=m.stages.map((v,i)=>'<i class="'+(i<g.index?'past':i===g.index?'now':'')+'"></i>').join('');
    set('gun',g.weapon.name);set('taskID',rules[g.rule].name);
    set('hazardIndex',code(m));set('hazardTitle',YiQiWeather.names[g.stage.hazard][0]);set('hazardTip',YiQiWeather.names[g.stage.hazard][1]);
    for(const el of $('skills').children)delete el.dataset.guide;
    set('sideGun',g.weapon.name);set('sideWeather',YiQiWeather.names[g.stage.hazard][0]);set('sideTip',YiQiWeather.names[g.stage.hazard][1]);
    ship($('craft'),g.variant);
    hud(g);
  }
  function tracking(g){
    const p=g.p,foe=g.enemies.find(e=>e.id===p.lock);
    const foeName=foe?.task==='module'&&g.boss?YiQiFoes.modules[g.boss.kind][0]:YiQiFoes.names[foe?.kind];
    const label=foe?foeName+' · '+Math.round(YiQiCore.distance(p,foe))+' m':'自动索敌 · '+g.range+' m';
    set('radarText',label);set('sideRange',label);set('lockTitle',foe?'切换目标':'手动锁定');
    return foe
  }
  function charge(g,boss){
    const attack=boss&&g.threats.reduce((soon,a)=>a.source===boss.id&&(!soon||a.time<soon.time)?a:soon,null);
    const el=$('charge');
    if(el.hidden===!!attack)el.hidden=!attack;
    if(attack)set('charge',({rush:'冲撞',blast:'爆破',beam:'射线'}[attack.type]||'蓄力')+' '+Math.max(.1,attack.time).toFixed(1)+'s');
  }
  function hud(g){
    const p=g.p,h=g.hint,cue=coaching(g);
    set('time',time(g.t));set('level','LV. '+fmt(g.level));set('xp',Math.floor(g.xp)+' / '+g.need+' XP');
    setBar($('xpMeter'),g.xp/g.need);
    set('score',fmt(g.score,7));set('streak',g.combo>1?'连击 × '+g.combo:'击毁 '+fmt(g.totalKills));
    set('powerOut',p.throttle+'%');set('velocity',fmt(g.speed,3));
    set('split',power[p.power].split.join('/'));
    for(const el of modeButtons)el.classList.toggle('active',el.dataset.id===p.power);
    set('powerName',power[p.power].name);
    set('assistTitle',p.assist?'辅助开启':'辅助驾驶');$('assistTitle').parentElement.classList.toggle('active',p.assist);
    const foe=tracking(g);
    if($('field').classList.contains('rails')){
      set('sideSpeed',fmt(g.speed,3)+' m/s');set('sideSplit',power[p.power].split.join(' / '));
      radarCopy.clearRect(0,0,320,320);radarCopy.drawImage($('radar'),0,0)
    }
    set('contacts',fmt(g.enemies.length));
    set('taskName',h.title);set('taskTip',h.detail);setBar($('taskMeter'),h.ratio);
    for(const [k,v] of Object.entries(vitals)){
      set('v-'+k,Math.ceil(p[k]));set('max-'+k,' / '+p[v[3]]);setBar($('m-'+k),p[k]/p[v[3]]);
    }
    for(const [k,v] of Object.entries(skills)){
      const cd=p.cool[k],el=$('sk-'+k);
      const live=k==='scan'?g.scanLeft:k==='shield'?p.barrier:k==='drone'?p.drones:0;
      const dry=cd<=.001&&p.energy<v.cost;
      const text=cd>.001?Math.max(.1,cd).toFixed(1)+'s':dry?'缺能':v.cost?'耗 '+v.cost:'就绪';
      if(live>0)el.style.setProperty('--active',clamp(live/({scan:4+1.5*(g.up.scope||0)+.3*g.tech.lens,shield:2.6+.7*(g.up.wall||0),drone:10+2*(g.up.wing||0)+.5*g.tech.wing}[k]||1),0,1).toFixed(3));
      el.classList.toggle('cue',k===cue);
      const stamp=g.mission.id+'-'+g.index+'-'+g.level+'-'+g.tech.wing+'-'+g.tech.lens;
      if(el.dataset.guide!==stamp){
        el.dataset.guide=stamp;el.title=v.name+' ['+v.key+'] · '+v.cost+' 能量 / '+ +g.duration(k).toFixed(2)+' 秒 · '+skillInfo(g,k)
      }
      set('cd-'+k,text);setBar(skillBars[k],cd/g.duration(k));
      el.classList.toggle('live',live>0);el.classList.toggle('rest',!live&&cd>.001);el.classList.toggle('dry',dry);
    }
    const boss=g.boss;$('boss').hidden=!boss;
    if(boss){
      set('bossTitle',g.mission.bossName+' · '+['','Ⅰ','Ⅱ','Ⅲ'][boss.phase]+'   '+Math.ceil(boss.hp/boss.max*100)+'%'+(boss.modules?'  ◇ '+boss.modules:''));
      charge(g,boss);
      setBar($('boss').querySelector('i'),boss.hp/boss.max)
    }
    const hint=g.mission.id===0&&g.index===0&&g.time<7.5&&!g.stats.firstMove;
    $('message').hidden=g.noticeTime<=0&&!hint||g.noticeTime>0&&!!foe&&g.message.startsWith('已锁定');
    if(!$('message').hidden){
      const upright=$('field').classList.contains('vertical');
      const low=upright?p.x>1030:p.y>595;
      $('message').classList.toggle('high',low&&!boss);
      set('message',g.noticeTime>0?g.message:matchMedia('(pointer:coarse)').matches?'拖动移动 · 自动开火':'拖动或 WASD 移动 · 自动开火')
    }
  }

  function map(sector,practice,voyage=false){
    const key=practice?true:voyage?'voyage':false;
    const sec=sectors[sector],slot=S.summary(key),open=S.unlocked();
    const pool=missions.filter(m=>!!m.voyage===!!voyage);
    const nav=sectors.map(s=>btn('sector','<b>'+fmt(s.id+1)+'</b>'+s.name,(s.id===sector?'active':''),'',s.id)).join('');
    const list=pool.filter(m=>m.sector===sector).map(m=>{
      const r=S.data.records[m.id],locked=!practice&&!voyage&&m.id>open;
      const desc=voyage?m.brief:rules[m.rule].name+' · '+m.stages.length+' 航段';
      return btn('select','<div class="index">'+code(m)+' '+(locked?'未开放':slot?.id===m.id?'可继续':r?stars(r.stars):voyage?'双分岔':rules[m.rule].name)+'</div><b>'+m.title+'</b><small>'+desc+'</small>',(!practice&&m.id===open||slot?.id===m.id)?'active':'','',m.id,locked)
    }).join('');
    const title=voyage?(practice?'支线演练':'自由航程'):practice?'自由演练':'战役星图';
    const count=pool.filter(m=>S.data.records[m.id]).length;
    const alt=practice?(voyage?'simMap':'simVoyages'):voyage?'map':'voyages';
    dialog(head(title,practice?'SIMULATOR  /  无进度限制':(voyage?'VOYAGES':'CAMPAIGN')+'  /  '+count+' OF '+pool.length)+
      '<div class="sectors">'+nav+'</div>'+strip('<b>'+sec.name+'</b>','<small>'+sec.en+'</small>','<span class="spacer"></span>',btn(alt,voyage?'主线':'支线','','map'),btn(practice?'map':'sim',practice?'返回战役':'全部演练','','sim'))+
      '<p>'+(voyage?'每次飞行 10 段，每段换一个目标。第 2 和第 6 段后由你选航路。'+(practice?'演练共用一个独立存档。':'与主线分开存档，任意星区均可出发。'):sec.story)+'</p>'+
      (slot&&!!missions[slot.id].voyage===!!voyage?actions(primary('resume',missions[slot.id].title+' · 继续第 '+(slot.index+1)+' 段','launch',key==='voyage'?key:practice?1:0)):'')+
      '<div class="mission-list mt '+(voyage?'voyage-list':'')+'">'+list+'</div>'+
      (voyage?'':practice?'<p class="mt">演练单独存档，战果不计入战役。可从任意航段起飞。</p>':'<p class="mt">按星图顺序开辟航路。已点亮的任务可以重飞。</p>'),'wide');
  }
  function sim(){
    const slot=S.summary(true);
    const glyphs=['attack','shield','field','scan','classic','lock','pulse','map','pilot','dash','drone','warning'];
    dialog(head('演练中心','SIMULATOR  /  '+Object.keys(rules).length+' 种任务')+
      (slot?actions(primary('resume','继续演练 · '+missions[slot.id].title,'launch',1)):'')+
      '<p class="mt">任选一种任务试飞，或从星图指定航段。演练进度独立保存，战役奖励不变。</p>'+
      '<div class="atlas mt">'+Object.entries(rules).map(([k,r],i)=>btn('rule','<b>'+icon(glyphs[i])+r.name+'</b><small>'+r.tip+'</small>','rulecard','',k)).join('')+'</div>'+
      actions(btn('simMap','演练星图','','map'),btn('hangar','更换武装','','ship')),'wide')
  }
  function briefing(id,practice,index,drill=false){
    const m=missions[id],s=sectors[m.sector],a=m.stages[index],slotKey=practice?true:m.voyage?'voyage':false,slot=S.summary(slotKey);
    const setting=S.data.settings,rule=a.rule||(m.rule==='boss'&&index<m.stages.length-1?'hunt':m.rule);
    const warning=slot?'<p class="mt warm">重新出发会替换'+(practice?'演练':m.voyage?'自由航程':'战役')+'中「'+missions[slot.id].title+'」的航段存档。</p>':'';
    const picker=practice?strip('<b>起飞航段</b>',...m.stages.map((v,i)=>btn('startAt',String(i+1),i===index?'active':'','',i)),btn('drill',drill?'单段结算':'连续航行',drill?'active':'',drill?'check':'replay')):'';
    dialog(head(m.title,(practice?'演练':m.voyage?'自由航程':'战役')+'  /  '+s.name+'  /  '+code(m))+
      '<p>'+m.brief+'</p>'+picker+
      (m.voyage?'<p class="mt">第 2、6 段后选航路。为保留故事，支线需要手动跃迁。'+(practice&&index>1?'直接跳段时默认此前走 A 线。':'')+'</p>':'')+
      '<div class="hint"><strong>'+rules[rule].name+' · '+(drill?'仅练第 '+(index+1)+' 段':m.stages.length+' 航段')+'</strong>'+rules[rule].tip+(rule==='survey'?'<br>校准后会触发拦截，穿过中继环可跳过部分敌机。':'')+(m.boss&&(!drill||rule==='boss')?'<br>终段首领 · '+m.bossName:'')+'</div>'+
      '<p>'+icon('warning')+YiQiWeather.names[a.hazard].join(' · ')+'</p>'+
      difficulties()+'<div class="inline">'+icon('ship')+'<b>'+guns[setting.variant].name+'</b><span class="spacer"></span>'+btn('hangar','机库','','settings')+'</div>'+
      (id===0&&!practice?'<p class="mt">拖动或按 WASD 移动，主炮自动射击。先扫描，再靠近敌群释放脉冲。点任务栏的「?」随时查看战术。</p>':'')+
      warning+actions(slot?.id===id?btn('resume','继续航段','','save',m.voyage&&!practice?'voyage':practice?1:0):btn('back','返回','','back'),primary('start',slot?'重新出发':'确认出发','launch')))
  }
  function yard(id){
    const deck=S.data,{variant}=deck.settings,p=YiQiHulls.liveries[id],info=S.finish(id);
    const sector=id?sectors[id-1].name:'奥德赛号';
    const need=info.cost-deck.bank;
    const label=info.active?'正在使用':info.owned?'装配涂装':!info.open?'尚未开放':need>0?'还差 '+need+' 点':'兑换并装配 · '+info.cost+' 点';
    const paintCard=(l,i)=>{
      const a=S.finish(i),tag=a.active?'装配中':a.owned?'已兑换':a.open?a.cost+' 点':'未开放';
      return btn('previewPaint','<canvas width="132" height="122" data-model="'+i+'"></canvas>'+
        '<span><b>'+l.name+'</b><small class="'+(a.active?'green':a.open&&!a.owned?'warm':'')+'">'+tag+'</small></span>',
        'chip-paint '+(i===id?'active':''),'',i,false,i?sectors[i-1].name:'原厂')
    };
    dialog(head('星区涂装','SHIPYARD　<span class="collection">'+fmt(deck.paint.owned.length)+' / 12　·　'+deck.bank+' 点可用</span>')+
      '<div class="showcase" style="--paint:'+p.color+'"><div class="projection"><canvas id="heroShip" width="636" height="448"></canvas>'+
      '<small><span>'+guns[variant].en+'　/　</span>'+guns[variant].name+'</small></div>'+
      '<section><small class="tone">'+fmt(id)+'　 /　'+sector+'</small><h3>'+p.name+'</h3><p>'+p.desc+'</p>'+
      '<p class="paintNote">'+(info.owned?'仅改变外观，所有武装通用。':info.open?'兑换后可反复切换。用于涂装的点数不随改装返还。':'完成「'+sector+'」任意一项战役或自由航程后，可用 '+info.cost+' 点兑换。')+'</p>'+
      btn('equipPaint',label,'primary',info.active?'check':info.available?'ship':'',id,!info.available||info.active)+'</section></div>'+
      '<div class="paints">'+YiQiHulls.liveries.map(paintCard).join('')+'</div>'+
      actions(btn('back','返回','','back')),'wide yard');
    ship($('heroShip'),variant,.39,id);
    for(const el of $('panel').querySelectorAll('[data-model]')){
      ship(el,variant,0,Number(el.dataset.model))
    }
  }
  function logbook(sector){
    const rec=S.data.records,items=missions.filter(m=>m.sector===sector),sec=sectors[sector];
    const done=items.filter(m=>rec[m.id]),data=S.data,starsTotal=Object.values(rec).reduce((sum,r)=>sum+r.stars,0);
    const nav=sectors.map(s=>btn('logSector','<b>'+fmt(s.id+1)+'</b>'+s.name,(s.id===sector?'active':''),'',s.id)).join('');
    const strong=done.sort((a,b)=>rec[b.id].score-rec[a.id].score)[0];
    const progress=items.map(m=>{
      const r=rec[m.id],route=r?.routes?['AA','AB','BA','BB'].filter((k,i)=>r.routes&(1<<i)).join(' / '):'';
      const kind=m.voyage?'航程':'战役';
      const head='<span><small class="index">'+kind+' '+code(m)+'</small><b>'+m.title+'</b></span>';
      return btn('entry',head+'<span class="logscore">'+(r?stars(r.stars)+'<small>'+fmt(r.score,5)+' 分</small>'+(route?'<small class="logroutes">'+route+'</small>':''):'<small>未完成</small>')+'</span>',
        r?'record':'record empty','',m.id,!r)
    }).join('');
    dialog(head('航行日志','LOGBOOK　 /　战役与自由航程')+
      stats(['已完成',Object.keys(rec).length+' / '+missions.length],['已获星级',starsTotal+' / '+(missions.length*3)],['击毁',data.stats.kills])+
      '<div class="sectors">'+nav+'</div>'+
      strip('<b>'+sec.name+'</b>','<small>'+done.length+' / 10</small>','<span class="spacer"></span>',btn('yard','星区涂装','','ship',sector+1))+
      '<p>'+(strong?'本区最高分 · '+strong.title+'　'+rec[strong.id].score+' 分。点亮的记录可回看任务结尾。':sec.story)+'</p>'+
      '<div class="grid2 mt loglist">'+progress+'</div>'+
      '<p class="mt">累计完成 '+data.stats.missions+' 次，战斗时间 '+Math.floor(data.stats.time/3600)+' 小时 '+Math.floor(data.stats.time%3600/60)+' 分钟。含重飞胜局，演练不计入。</p>'+
      actions(btn('back','返回','','back'),btn('map','战役星图','','map'),btn('voyages','自由航程','','launch')),'wide journal')
  }
  function entry(id){
    const r=S.data.records[id],m=missions[id],best=r.best;
    const details=best?'<div class="logdetail"><canvas id="bestShip" width="254" height="204"></canvas>'+
      '<div><small class="tone">最高分时的配置</small><h3>'+guns[best.weapon].name+'  /  '+YiQiHulls.liveries[best.paint].name+'</h3>'+
      '<p>'+modes[best.difficulty].label+' · '+time(best.time)+' · 击毁 '+best.kills+' · 连击 × '+best.combo+'</p></div></div>':
      '<p class="mt">旧记录未保存最高分时的配置。</p>';
    const routes=m.voyage?'<h3 class="subhead">完成过的航路</h3>'+
      (r.routes?[0,1,2,3].map(i=>(r.routes&(1<<i))?'<p class="tone">'+(i&2?'B':'A')+(i&1?'B':'A')+'　'+m.stages[1].choices[i>>1].name+' → '+m.stages[5].choices[i&1].name+'</p>':'').join(''):'<p>旧记录未保存分岔选择。</p>'):'';
    dialog(head(m.title,(m.voyage?'自由航程':'战役')+'  /  '+sectors[m.sector].name+'  /  '+code(m))+
      stats(['最高星级',stars(r.stars)],['最高分',r.score],['最快时间',time(r.time)])+
      details+'<h3 class="subhead">返航记录</h3><p>'+m.outro+'</p>'+routes+
      actions(btn('back','返回日志','','back'),primary('replayEntry','重飞任务','replay',id)));
    if(best)ship($('bestShip'),best.weapon,.32,best.paint)
  }
  function hangar(){
    const s=S.data.settings;
    dialog(head('奥德赛号 · 机库','HANGAR  /  OD — 07')+
      '<div class="finish-bar"><span><i style="background:'+YiQiHulls.liveries[S.data.paint.active].color+'"></i>'+YiQiHulls.liveries[S.data.paint.active].name+'</span><small>'+S.data.paint.owned.length+' / 12</small>'+btn('yard','星区涂装','','ship')+'</div>'+
      '<div class="grid3">'+guns.map((gun,i)=>btn('weapon','<canvas width="320" height="210" data-ship="'+i+'"></canvas><span class="index">'+gun.en+'</span><strong>'+gun.name+'</strong><small>'+gun.desc+'</small><small class="tone">'+(i===s.variant?'已装配  ·  ':'')+gun.damage+(i===2?' × 2':'')+' 威力  /  '+gun.cd+' s</small>','card '+(i===s.variant?'active':''),'',i)).join('')+'</div>'+
      strip('<b>常驻改装</b>','<span class="warm">可用 '+S.data.bank+' 点</span>','<span class="spacer"></span>',btn('refund','返还点数','','replay','',!S.invested))+
      '<div class="grid3">'+Object.entries(masters).map(([k,[name,desc]])=>{
        const lv=S.data.tech[k]||0;
        return btn('buy','<b>'+name+' · '+lv+'/5</b><span class="warm">'+(lv===5?'已满':'消耗 '+(lv+1)+' 点')+'</span><small>'+desc+'</small>','chip','',k,lv>=5||S.data.bank<=lv)
      }).join('')+'</div><p class="mt">完成新的战役或航程、提高星级可得改装点。武装与常驻改装在新出发时生效，涂装也可用于续飞。</p>'+
      actions(btn('back','完成装配','primary','check')),'wide garage')
  }
  function controls(g){
    const p=g.p;
    dialog(head('飞行控制','SYSTEMS  /  '+g.weapon.name)+
      '<p>选择引擎、护盾与武器的供能比例。火控增伤，巡航提速回能，护盾加快恢复。</p>'+
      '<div class="grid2 mt">'+Object.entries(power).map(([k,v])=>btn('pilotPower',v.name+'  '+v.split.join(' / '),k===p.power?'active':'','',k)).join('')+'</div>'+
      range('throttle','引擎推力')+toggle('assist','辅助驾驶 · 松手自动接近目标')+
      '<div class="hint">'+icon('scan')+' '+YiQiWeather.names[g.stage.hazard].join(' · ')+'</div>'+
      actions(btn('lock','切换锁定','','lock'),primary('resumeGame','返回战场','launch')) )
  }
  function settings(inFlight){
    const s=S.data.settings;
    dialog(head('系统设置','PREFERENCES  /  '+$('version').textContent)+
      range('music','配乐')+range('fx','音效')+(inFlight?'<p>暂停期间配乐已停止，继续飞行时按新音量播放。</p>':'')+
      '<div class="grid2 mt">'+toggle('mute','全局静音')+toggle('reduced','减少动态效果')+toggle('damage','伤害数字')+toggle('autoJump','自动跃迁')+toggle('assist','辅助驾驶')+btn('fullscreen','全屏切换','','full')+'</div>'+
      strip('<b>画质</b>',choices('density',{auto:'自动',low:'节能',high:'高清'},s.density))+
      (inFlight?'':difficulties()+range('throttle','默认推力')+
        '<p>探索适合熟悉航线，王牌的来袭更快、更密。难度仅对新出发的任务生效。</p>')+
      (inFlight?actions(btn('export','导出存档','','save')):actions(btn('export','导出存档','','save'),btn('import','导入存档','','classic')))+
      '<p class="mt">'+(S.warning?'<span class="warm">'+esc(S.warning)+'</span>':'进度保存在此浏览器。')+' 辅助驾驶会接近目标，必要时请手动规避、释放技能。</p>'+
      actions(primary('back','完成','check')))
  }
  function help(g){
    const item=(ic,name,text,color)=>'<div class="help-item" style="--tone:'+(color||'#81e4f6')+'">'+icon(ic)+'<b>'+name+'</b><p>'+text+'</p></div>';
    dialog(head('飞行手册','FLIGHT MANUAL  /  OD — 07')+
      '<p>点击目标栏「?」或按 H 打开当前战术。金色边角提示可用技能，顶边亮条表示持续效果，数字显示剩余冷却。拖动战场或使用 WASD、方向键控制飞船。主炮自动向射程内的敌人开火，点按敌机或按 L 切换锁定。紧急时对准空隙相移。亮起的核心是船体判定中心。</p>'+
      '<p>机身左弧为护盾，右弧为能量。红色双括号跟踪主炮目标，金色标记为手动锁定，距离变红表示超出射程。主炮优先攻击首领外挂装甲。红橙线和红圈预告攻击，青绿标记引导任务。跃迁补满护盾和能量，修复 12 点船体。</p>'+
      (g?'<div class="hint"><strong>'+rules[g.rule].name+' · '+esc(g.hint.title)+'</strong>'+rules[g.rule].tip+'<br>'+YiQiWeather.names[g.stage.hazard].join(' · ')+'</div>'+tags(g):'')+
      '<h3 class="subhead">识别威胁</h3><p>蓝圈精英偏转火力，紫圈精英吸取能量，带三点的精英会加射散弹。扫描可压制三种能力。首领转阶段时展开紫色联结，瞄准外侧部件，击破后集中打核心。</p>'+
      '<h3 class="subhead">主动系统</h3><div class="grid2">'+Object.values(skills).map((v,i)=>item(Object.keys(skills)[i],v.name+' ['+v.key+'] · '+v.cost+' 能量 / '+(g?+g.duration(Object.keys(skills)[i]).toFixed(2):v.cd)+' 秒',skillInfo(g,Object.keys(skills)[i]),v.color)).join('')+
      item('power','配电 [1 – 4]','均衡、巡航、火控或护盾。窄屏点右下角闪电进入飞行控制。')+'</div>'+
      '<h3 class="subhead">驾驶与界面</h3><p>辅助驾驶 T · 跃迁 Enter · 静音 M · 全屏 F · 暂停 Esc / P · 升级 1 / 2 / 3。收集绿色维修件和黄色能量包，护盾脱战 3.5 秒后自动恢复。</p>'+
      '<h3 class="subhead">任务技法 · 每次 +160 基础分</h3><div class="grid2">'+techniques.map(([key,name,ic,tip])=>item(ic,name+(g?.maneuvers[key]?' · 已用 '+g.maneuvers[key]+' 次':''),tip,'#ffd189')).join('')+'</div>'+
      '<h3 class="subhead">强化联动</h3><p>同一任务装上指定两项即可激活，等级无需升满。每个任务可重选两次。</p><div class="grid2 mt">'+YiQiCore.links.map(l=>item(l.icon,l.name+(g&&YiQiCore.linked(g,l.key)?' · 已激活':''),l.parts.map(x=>upgrades[x][0]).join(' + ')+'。'+l.text,'#94efcc')).join('')+'</div>'+
      '<h3 class="subhead">强化图鉴</h3><div class="grid2">'+Object.entries(upgrades).map(([k,v])=>item(v[2],v[0]+' · 上限 '+v[3]+' 级',v[1])).join('')+'</div>'+
      actions(primary('back','返回','back')),'wide')
  }
  function pause(g){
    dialog(head('飞行暂停',code(g.mission)+'  /  '+g.mission.title+'  /  '+time(g.t),'resumeGame')+
      '<p>'+esc(g.hint.title)+' · '+esc(g.hint.detail)+'</p>'+(S.warning?'<p class="warm">'+esc(S.warning)+'</p>':'')+tags(g)+activeLinks(g)+
      '<div class="stack mt">'+primary('resumeGame','继续飞行','launch')+
      btn('tactics','本段战术 · '+rules[g.rule].name,'','field')+
      '<div class="grid2">'+btn('systems','飞行控制','','power')+btn('help','飞行手册','','manual')+btn('settings','系统设置','','settings')+btn('retryAsk','重开任务','','replay')+'</div>'+
      (S.volatile?btn('export','立即导出存档','','save'):'')+btn('home',S.volatile?'返回主界面 · 临时保存':'保存并返回主界面','','home')+'</div>','narrow')
  }
  function linkText(g,k){
    const pair=YiQiCore.links.find(l=>l.parts.includes(k));
    if(!pair)return '';
    const partner=pair.parts.find(x=>x!==k);
    const have=!!g.up[partner],active=YiQiCore.linked(g,pair.key);
    return '<span class="combo-hint '+(have?'green':'muted')+'">'+(active?'已激活':have?'本次激活':'搭配 '+upgrades[partner][0])+' · '+pair.name+'</span>'+(have&&!active?'<small>'+pair.text+'</small>':'')
  }
  function upgrade(g){
    dialog(head('选择一项强化','LINK UPGRADE  /  LV. '+fmt(g.level),'')+
      '<div class="grid3">'+g.offer.map((k,i)=>{
        const [name,desc,ic,max]=upgrades[k];
        const tone=skills[ic]?.color||(ic==='attack'?'#ffac72':'#ffe194');
        return btn('choose','<span class="inline"><span class="index">'+((g.up[k]||0)+1)+' / '+max+' 级</span><span class="spacer"></span><kbd>'+(i+1)+'</kbd></span><span class="mod-core" style="--glow:'+tone+'">'+icon(ic)+'</span><strong>'+name+'</strong><small>'+desc+'</small>'+linkText(g,k),'card','',k)
      }).join('')+'</div>'+strip('<small>已暂停 · 强化持续到任务结束</small>','<span class="spacer"></span>',btn('home','保存离开','','save'),btn('reroll','重选 × '+g.rerolls,'','replay','',!g.rerolls))+
      tags(g)+activeLinks(g),'wide')
  }
  function activeLinks(g){
    const names=YiQiCore.links.filter(l=>YiQiCore.linked(g,l.key)).map(l=>l.name);
    return names.length?'<div class="green">已联动 · '+names.join(' / ')+'</div>':''
  }
  function transit(g){
    const n=g.index+1;
    if(g.fork){
      dialog(head('航线分岔','DECISION  /  '+g.mission.title+' · '+fmt(n)+' / 10','')+
        '<p>'+g.stage.question+'</p><div class="grid2 mt">'+
        g.stage.choices.map((c,i)=>btn('decide','<div class="index">'+(i?'B':'A')+'　'+icon('arrow')+'</div><strong>'+c.name+'</strong><small>'+c.tip+'</small>','card fork','',i)).join('')+'</div>'+
        '<p class="mt">选择会改变接下来两段的目标、敌群和环境。当前强化继续生效。</p>'+
        actions(btn('home','保存分岔并离开','','save')))
      return
    }
    const next=g.stageAt(n),rule=next.rule||(g.mission.boss&&g.index===g.mission.stages.length-2?'boss':g.rule);
    dialog(head('航道已打通','JUMP READY  /  '+fmt(n)+' → '+fmt(n+1),'')+
      (next.story?'<p class="tone">'+next.story+'</p>':'')+
      '<p>下一段 · '+rules[rule].name+'　'+rules[rule].tip+'</p>'+
      '<div class="hint">'+YiQiWeather.names[next.hazard].join(' · ')+'</div>'+
      '<p>跃迁修复 12 点船体，回满护盾和能量。</p>'+actions(btn('home','保存离开','','save'),primary('jump','跃迁  ↵','dash')),'narrow')
  }
  function moves(g){
    const labels={disarm:'静默拆雷',uplink:'屏障中继',supply:'支援维修',slip:'借道加速',recycle:'拆解补盾'};
    const list=Object.entries(labels).filter(([k])=>g.maneuvers[k]).map(([k,v])=>v+' × '+g.maneuvers[k]);
    return list.length?'<p class="green">战术加分 · '+list.join(' / ')+'</p>':''
  }
  function end(g,report){
    const won=g.flight==='victory',fail=esc(g.reason),m=g.mission;
    dialog(head(won?(g.drill?'单段通过':'任务完成'):'失去信号',(g.practice?'演练':m.voyage?'自由航程':'战役')+'  /  '+code(m)+'  /  '+m.title,'')+
      (won?'<div class="inline"><span class="starbig">'+stars(report.stars)+'</span><b class="warm">'+(g.practice?'演练完成':'改装点 +'+report.bonus)+'</b></div><p>'+(g.drill?'已完成第 '+(g.index+1)+' 段 · '+rules[g.rule].name:m.outro)+'</p>':
        '<p class="warm">'+fail+'</p><div class="hint">'+rules[g.rule].tip+' '+YiQiWeather.names[g.stage.hazard][1]+'</div>')+
      stats(['战斗时间',time(g.t)],['击毁',g.totalKills],['得分',won?report.score:Math.round(g.score*g.mode.bonus)])+
      '<p>最高连击 × '+g.topCombo+'　船体 '+Math.ceil(g.p.hp)+' / '+g.p.maxHp+'　'+modes[g.difficulty].label+'</p>'+
      (won&&!g.practice?'<div class="rewardLine">'+
        (report.high?'<span class="green">最高分纪录</span>':'<span>最高分 '+(S.data.records[m.id]?.score||0)+'</span>')+
        (report.newSector&&!S.finish(m.sector+1).owned?btn('yard','新涂装 · '+YiQiHulls.liveries[m.sector+1].name,'','ship',m.sector+1):btn('logbook','查看日志','','manual',m.sector))+'</div>':'')+
      (S.warning?'<p class="warm">'+esc(S.warning)+'</p>':'')+moves(g)+tags(g)+(won?'<p>完成任务得一星。船体保留 55% 再得一星，连击达到 8 或总受击低于 35 再得一星。</p>':'')+
      actions(btn('home','主界面','','home'),btn('retry','重试',won?'':'primary','replay'),
        g.practice?btn('sim','演练中心',won?'primary':'','sim'):m.voyage?btn('voyages','自由航程',won?'primary':'','map'):won&&m.id<71?primary('next','下一任务'):btn('map','星图',won?'primary':'','map')))
  }
  const confirm=(name,tip,action,label)=>dialog(head(name,'YiQi  /  操作确认')+'<p>'+esc(tip)+'</p>'+actions(btn('back','取消'),primary(action,label,'check')),'narrow');
  globalThis.YiQiUI={$,set,icon,dialog,close,sync,toast,home,stage,hud,tracking,charge,map,sim,briefing,hangar,yard,logbook,entry,controls,settings,help,tactics,pause,upgrade,transit,end,confirm};
})();
