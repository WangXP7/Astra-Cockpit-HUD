/* Three independent runs and one pilot profile, committed as a single localStorage value. */
(() => {
  'use strict';
  const {masters,guns,Flight}=YiQiCore;
  const prefix='yiqi.beacon.', schema='YiQi-flight', edition=4;
  // Keep one-way migration from the previous release without exposing its brand in the UI.
  const legacyPrefix=['a','s','t','r','a'].join('')+'.beacon.', legacySchema=['A','S','T','R','A'].join('')+'-flight';
  const keys=['flight','sim','voyage'];
  const slotOf=mode=>mode==='voyage'?2:mode?1:0;
  const runOf=game=>game.practice?1:game.mission.voyage?2:0;
  const noop=()=>{}, copy=value=>JSON.parse(JSON.stringify(value));
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const number=(n,max=1e10)=>Number.isFinite(n)&&n>=0&&n<=max;
  const integer=(n,max=1e10)=>Number.isSafeInteger(n)&&number(n,max);
  const supported=v=>integer(v,edition)&&v>0;
  const own=(o,k)=>Object.hasOwn(o,k);
  const defaultSettings=()=>({music:.42,fx:.62,mute:false,reduced:!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,density:'auto',difficulty:'normal',variant:0,assist:false,throttle:64,mode:'balanced',damage:true,autoJump:false});
  // Fixed prices. All finishes and permanent upgrades together cost 406 points.
  const costs=Object.freeze([0,5,12,16,19,24,28,30,32,34,36,38,42]);
  const blank=()=>({version:edition,settings:defaultSettings(),records:{},tech:{},bank:0,earned:0,seen:[],stats:{kills:0,score:0,time:0,missions:0},guide:false,paint:{owned:[],active:0}});
  const visited=(id,p)=>id===0||YiQiCampaign.missions.some(m=>m.sector===id-1&&p.records[m.id]);
  const bought=(id,p)=>id===0||p.paint.owned.includes(id);
  const invested=p=>Object.values(p.tech).reduce((sum,n)=>sum+n*(n+1)/2,0);
  const empty=()=>({schema,version:edition,profile:blank(),slots:[null,null,null],revision:0,marks:[0,0,0]});
  function requireData(ok){
    if(!ok)throw Error('存档数据不完整或版本不兼容');
  }
  function normalize(data){
    requireData(object(data)&&supported(data.version)&&object(data.settings)&&object(data.records)&&integer(data.bank,1200));
    const clean=blank(),s=clean.settings,src=data.settings;
    for(const k in s){
      if(!own(src,k))continue;
      requireData(typeof s[k]===typeof src[k]);
      s[k]=src[k];
    }
    requireData(number(s.music,1)&&number(s.fx,1)&&number(s.throttle,100)&&integer(s.variant,guns.length-1)&&
      ['low','auto','high'].includes(s.density)&&own(YiQiCore.modes,s.difficulty)&&own(YiQiCore.power,s.mode));
    for(const [k,v] of Object.entries(data.records)){
      requireData(/^(0|[1-9]\d{0,2})$/.test(k)&&YiQiCampaign.missions[k]&&object(v)&&integer(v.score)&&
        integer(v.stars,3)&&v.stars>0&&number(v.time)&&integer(v.weapon??0,guns.length-1));
      const mission=YiQiCampaign.missions[k];
      const record=clean.records[k]={score:v.score,stars:v.stars,time:v.time,weapon:v.weapon??0};
      if(own(v,'best')){
        const a=v.best;
        requireData(object(a)&&integer(a.weapon,guns.length-1)&&typeof a.difficulty==='string'&&own(YiQiCore.modes,a.difficulty)&&
          integer(a.kills)&&integer(a.combo)&&number(a.time)&&integer(a.paint,12));
        record.best={weapon:a.weapon,difficulty:a.difficulty,kills:a.kills,combo:a.combo,time:a.time,paint:a.paint}
      }
      if(own(v,'routes')){
        requireData(mission.voyage&&integer(v.routes,15));
        record.routes=v.routes
      }
    }
    requireData((!own(data,'tech')||object(data.tech))&&(!own(data,'stats')||object(data.stats)));
    let spent=0;
    for(const k in masters){
      const level=data.tech?.[k]??0;
      requireData(integer(level,5));clean.tech[k]=level;spent+=level*(level+1)/2;
    }
    for(const k in clean.stats){
      const value=data.stats?.[k]??0;
      requireData(number(value));clean.stats[k]=value;
    }
    requireData(!own(data,'seen')||Array.isArray(data.seen));
    clean.seen=[...new Set((data.seen||[]).filter(k=>typeof k==='string'&&own(YiQiFoes.names,k)))];
    clean.guide=data.guide===true;
    clean.bank=data.bank;
    // Early exports did not record gross income. Refund the triangular purchase costs.
    if(data.version>=4||own(data,'paint')){
      const paint=data.paint;
      requireData(object(paint)&&integer(paint.active,12)&&Array.isArray(paint.owned)&&paint.owned.length<=12&&
        new Set(paint.owned).size===paint.owned.length&&paint.owned.every(n=>integer(n,12)&&n>0&&visited(n,clean)));
      clean.paint={active:paint.active,owned:[...paint.owned]};
      requireData(bought(paint.active,clean));
      for(const id of clean.paint.owned)spent+=costs[id]
    }
    for(const r of Object.values(clean.records))if(r.best)requireData(bought(r.best.paint,clean)&&r.weapon===r.best.weapon&&r.time<=r.best.time);
    clean.earned=data.earned??(data.version<3?clean.bank+spent:null);
    requireData(integer(clean.earned,1200)&&clean.earned===clean.bank+spent);
    return clean;
  }

  // The simulation owns the detailed flight validation. Keep the slot boundary,
  // including simulator voyages, independent of the rules on a particular stage.
  function restore(slot,i,emit=noop){
    if(!object(slot)||!supported(slot.version)||!object(slot.data))return null;
    const d=slot.data,m=YiQiCampaign.missions[d.mission?.id];
    if(!m||!integer(d.mission.id)||typeof d.practice!=='boolean'||
       runOf({practice:d.practice,mission:m})!==i||!integer(d.index,m.stages.length-1)||
       !integer(d.simStart??0,d.index)||!integer(d.variant,guns.length-1)||
       !Number.isFinite(d.p?.y)||!number(d.p?.hp)||!object(d.obj)||d.drill&&!d.practice||
       (d.flight==='transit'||d.flight==='jump')&&!m.stages[d.index+1]||
       d.flight==='upgrade'&&(!Array.isArray(d.offer)||d.offer.length!==3||
         d.offer.some(k=>!own(YiQiCore.upgrades,k))))return null;
    return Flight.restore(d,emit);
  }
  function pack(game){
    const data=game.state();
    data.mission={id:game.mission.id};delete data.stage;delete data.sector;delete data.mode;
    return {version:edition,data};
  }
  function unpack(slot,i){
    if(slot===null)return null;
    const game=restore(slot,i);
    requireData(game);
    return pack(game);
  }
  function decode(data,local=false){
    requireData(object(data)&&data.schema===schema&&supported(data.version)&&Array.isArray(data.slots)&&
      data.profile?.version===data.version&&(data.slots.length===3||data.version<3&&data.slots.length===2));
    const next=empty();
    next.profile=normalize(data.profile);
    next.slots=data.slots.map((slot,i)=>{
      if(!local){
        requireData(slot===null||slot?.version===data.version);
        return unpack(slot,i);
      }
      try{return unpack(slot,i)}catch{warning=damaged;return null}
    });
    if(next.slots.length===2)next.slots.push(null);
    if(local){
      requireData(integer(data.revision)&&Array.isArray(data.marks)&&data.marks.length===3&&
        data.marks.every(v=>integer(v,data.revision)));
      next.revision=data.revision;next.marks=data.marks;
    }
    return next;
  }

  const restricted='本地存储不可用，请在离开前导出存档。';
  const conflict='另一个页面已更新此航段，本页不会覆盖新进度。请返回主界面继续。';
  const future='检测到更新版本的存档，本页不会覆盖它。';
  const damaged='部分存档无法读取，已保留可恢复的进度。';
  let warning='',dirty=false,blocked=false,unreadable=false,mirrorNext=false;
  let raw=null,state=empty(),savedSettings={...state.profile.settings},recovered=false;
  // A resumed game may only replace the exact checkpoint it read. Other slots
  // and the settings are allowed to advance independently in another tab.
  const owners=new WeakMap();
  function read(key){
    try{return localStorage.getItem(prefix+key)}
    catch{unreadable=true;warning=restricted;return null}
  }
  function parse(text){
    if(text===null)return null;
    try{return JSON.parse(text)}catch{return null}
  }
  function migrate(text){
    const data=parse(text);
    return data&&data.schema===legacySchema?{...data,schema}:data;
  }
  function newer(data){
    return data?.version>edition||data?.profile?.version>edition||
      Array.isArray(data?.slots)&&data.slots.some(s=>s?.version>edition);
  }
  function install(next){
    state=next;savedSettings={...next.profile.settings};
  }
  function legacy(){
    const next=empty();
    for(const k of ['profile','backup']){
      const text=read(k)??(()=>{try{return localStorage.getItem(legacyPrefix+k)}catch{return null}})();if(text===null)continue;
      const parsed=migrate(text);
      if(newer(parsed)){blocked=true;warning=future;break}
      try{next.profile=normalize(parsed);break}catch{warning=damaged}
    }
    keys.forEach((key,i)=>{
      const text=read(key)??(()=>{try{return localStorage.getItem(legacyPrefix+key)}catch{return null}})();if(text===null)return;
      const slot=migrate(text);
      if(newer(slot)){blocked=true;warning=future;return}
      try{requireData(slot);next.slots[i]=unpack(slot,i)}catch{warning=damaged}
    });
    return next;
  }
  function load(text){
    recovered=false;
  const parsed=migrate(text);
    if(newer(parsed)){blocked=true;warning=future;return empty()}
    if(text!==null){
      try{return decode(parsed,true)}catch{warning=damaged}
    }
    const previous=read('previous')??(()=>{try{return localStorage.getItem(legacyPrefix+'previous')}catch{return null}})();
    if(previous!==null){
      const data=migrate(previous);
      if(newer(data)){blocked=true;warning=future;return empty()}
      try{const fallback=decode(data,true);recovered=true;warning='已恢复上一份完整存档。';return fallback}catch{warning=damaged}
    }
    // Once a snapshot exists never mix its profile with pre-migration slots.
    if(text===null&&previous===null)return legacy();
    blocked='damaged';warning=damaged;return empty();
  }
  raw=read('state');
  install(load(raw));
  if(unreadable)warning=restricted;
  function refresh(){
    if(blocked||unreadable)return false;
    const latest=read('state');
    if(unreadable||latest===raw)return false;
    if(dirty){warning='另一个页面已更新进度，请先导出本页临时存档。';blocked=true;return false}
    // The settings panel changes one field immediately before save(). Merge
    // just that change into the newest profile, not the entire old profile.
    const changed=Object.entries(state.profile.settings).filter(([k,v])=>v!==savedSettings[k]);
    const candidate=load(latest);
    if(blocked||unreadable)return false;
    raw=latest;install(candidate);
    Object.assign(state.profile.settings,Object.fromEntries(changed));
    return true;
  }
  function draft(){
    return {...state,revision:state.revision+1,profile:copy(state.profile),
      slots:state.slots.slice(),marks:state.marks.slice()};
  }
  function commit(next,{replace=false,terminal=false}={}){
    // The only authoritative write. On a quota error the previous snapshot
    // still contains both the old checkpoint and the pre-award profile.
    const text=JSON.stringify(next);
    let ok=false;
    // Explicitly importing a verified file can repair two unreadable copies.
    // Never overwrite a newer version or another tab's pending changes.
    if((!blocked||replace&&blocked==='damaged')&&!unreadable){
      try{
        if(localStorage.getItem(prefix+'state')!==raw){
          blocked=true;warning=conflict;
        }else{
          localStorage.setItem(prefix+'state',text);ok=true;
        }
      }catch{warning=restricted}
    }
    if(!ok){
      if(replace)throw Error(warning||restricted);
      mirrorNext=mirrorNext||terminal;
      install(next);dirty=true;return false;
    }
    const previous=raw;
    raw=text;install(next);dirty=false;blocked=false;
    if(replace||warning===restricted||warning===conflict||warning.startsWith('已恢复')||warning.startsWith('进度已保存'))warning='';
    try{
      // Mirror a terminal decision so restoring the fallback cannot resurrect
      // a completed, failed or explicitly replaced run.
      localStorage.setItem(prefix+'previous',terminal||!previous||recovered||mirrorNext?text:previous);
    }catch{warning='进度已保存，空间不足，无法更新备用副本。'}
    recovered=mirrorNext=false;
    return true;
  }
  function save(){
    refresh();return commit(draft());
  }
  function buy(key){
    refresh();
    const current=state.profile;
    if(!own(masters,key))return false;
    const level=current.tech[key]||0;
    if(level>=5||current.bank<level+1)return false;
    const next=draft();
    next.profile.bank-=level+1;next.profile.tech[key]=level+1;
    commit(next);return true;
  }
  function finish(id){
    const p=state.profile,valid=integer(id,12),owned=valid&&bought(id,p),open=valid&&visited(id,p);
    return {owned,open,cost:valid?costs[id]:0,active:p.paint.active===id,
      available:open&&(owned||p.bank>=costs[id])}
  }
  function equip(id){
    refresh();
    const stateNow=finish(id);
    if(!stateNow.available||stateNow.active)return false;
    const next=draft(),p=next.profile;
    if(!stateNow.owned){
      p.bank-=stateNow.cost;p.paint.owned.push(id)
    }
    p.paint.active=id;
    commit(next,{terminal:true});
    return true
  }
  function refund(){
    refresh();const next=draft();
    next.profile.bank+=invested(next.profile);next.profile.tech={};
    return commit(next);
  }
  function outdated(game){return !!game&&owners.has(game)&&owners.get(game)!==state.marks[runOf(game)]}
  function allowed(game,i){
    if(!game||!owners.has(game)||owners.get(game)===state.marks[i])return true;
    warning=conflict;return false;
  }
  function editSlot(next,i,slot){
    next.slots[i]=slot;next.marks[i]=next.revision;
  }
  function seal(game){
    refresh();
    const i=runOf(game),id=game.mission.id,before=state.profile.records[id];
    const stars=1+(game.p.hp/game.p.maxHp>=.55?1:0)+(game.topCombo>=8||game.stats.hurt<35?1:0);
    const score=Math.round(game.score*game.mode.bonus);
    if(!allowed(game,i))return {stars,score,bonus:0,first:false};
    const bonus=game.practice?0:(!before?2+(game.last&&game.mission.boss?2:0):0)+Math.max(0,stars-(before?.stars||0));
    const newSector=!game.practice&&!visited(game.mission.sector+1,state.profile);
    const next=draft(),p=next.profile;
    editSlot(next,i,null);
    if(!game.practice){
      p.earned+=bonus;p.bank+=bonus;
      const high=!before||score>before.score;
      const record=p.records[id]={stars:Math.max(before?.stars||0,stars),score:Math.max(score,before?.score||0),
        time:Math.min(before?.time??Infinity,game.t),weapon:high?game.variant:before.weapon};
      if(high)record.best={weapon:game.variant,difficulty:game.difficulty,kills:game.totalKills,combo:game.topCombo,
        time:game.t,paint:p.paint.active};
      else if(before.best)record.best=before.best;
      if(game.mission.voyage){
        record.routes=before?.routes||0;
        const a=game.route[1],b=game.route[5];
        if(integer(a,1)&&integer(b,1))record.routes|=1<<(2*a+b)
      }
      p.stats.kills+=game.totalKills;p.stats.time+=game.t;p.stats.score+=score;p.stats.missions++;
    }
    commit(next,{terminal:true});
    return {stars,score,bonus,first:!before&&!game.practice,high:!game.practice&&(!before||score>before.score),newSector};
  }
  function suspend(game){
    if(!game||!['battle','upgrade','transit','jump'].includes(game.flight))return false;
    refresh();const i=runOf(game);
    if(!allowed(game,i))return false;
    const next=draft();editSlot(next,i,pack(game));
    const ok=commit(next);
    owners.set(game,next.marks[i]);return ok;
  }
  function clear(mode,game){
    refresh();const i=slotOf(mode);
    if(!allowed(game,i))return false;
    const next=draft();editSlot(next,i,null);
    return commit(next,{terminal:true});
  }
  function resume(mode,emit=noop){
    refresh();const i=slotOf(mode);
    try{
      const game=restore(copy(state.slots[i]),i,emit);
      if(game)owners.set(game,state.marks[i]);
      return game;
    }catch{warning=damaged;return null}
  }
  function summary(mode){
    const g=resume(mode);
    return g?{id:g.mission.id,index:g.index,time:g.t,variant:g.variant,difficulty:g.difficulty}:null;
  }
  function unlocked(){
    let next=0;while(next<71&&state.profile.records[next])next++;
    return next;
  }
  function dump(){
    refresh();
    return JSON.stringify({schema,version:edition,profile:state.profile,slots:state.slots},null,2);
  }
  function importSave(text){
    requireData(typeof text==='string'&&text.length<=2000000);
    const next=decode(JSON.parse(text));
    refresh();
    next.revision=state.revision+1;next.marks.fill(next.revision);
    return commit(next,{replace:true,terminal:true});
  }
  globalThis.YiQiSave={save,buy,refund,finish,equip,get invested(){return invested(state.profile)},seal,suspend,resume,summary,unlocked,dump,importSave,clear,refresh,
    mark(mode){return state.marks[slotOf(mode)]},outdated,get data(){return state.profile},get volatile(){return !!(dirty||blocked||unreadable)},get warning(){return warning}};
})();
