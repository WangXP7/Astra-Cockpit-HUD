/* Two independent recovery slots for campaign and simulator. */
(() => {
  'use strict';
  const {clamp,masters,guns,Flight}=AstraCore;
  const prefix='astra.beacon.', edition=2;
  const defaultSettings=()=>({music:.42,fx:.62,mute:false,reduced:!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,density:'auto',difficulty:'normal',variant:0,assist:false,throttle:64,mode:'balanced',damage:true,autoJump:false});
  const blank=()=>({version:edition,settings:defaultSettings(),records:{},tech:{},bank:0,earned:0,seen:[],stats:{kills:0,score:0,time:0,missions:0},guide:false});
  function normalize(data){
    if(!data||typeof data!=='object'||Array.isArray(data)||!Number.isInteger(data.version)||data.version<1||data.version>edition)throw Error('存档版本不兼容');
    const clean=blank(),s=clean.settings,src=data.settings||{};
    for(const k in s){
      if(typeof s[k]!==typeof src[k])continue;
      if(typeof s[k]==='number'&&!Number.isFinite(src[k]))continue;
      s[k]=src[k]
    }
    s.music=clamp(s.music,0,1);s.fx=clamp(s.fx,0,1);
    s.throttle=clamp(s.throttle,0,100);
    if(!['low','auto','high'].includes(s.density))s.density='auto';
    if(!Object.hasOwn(AstraCore.modes,s.difficulty))s.difficulty='normal';
    if(!Object.hasOwn(AstraCore.power,s.mode))s.mode='balanced';
    if(!guns[s.variant])s.variant=0;
    for(const [k,v] of Object.entries(data.records||{})){
      if(!/^\d{1,2}$/.test(k)||!AstraCampaign.missions[k]||!v||!Number.isFinite(v.score))continue;
      clean.records[k]={score:Math.max(0,Math.round(v.score)),stars:clamp(Math.floor(v.stars)||1,1,3),time:Math.max(0,Number(v.time)||0),weapon:clamp(Math.trunc(v.weapon)||0,0,2)}
    }
    for(const k in masters)clean.tech[k]=clamp(Math.floor(data.tech?.[k])||0,0,5);
    for(const k in clean.stats)clean.stats[k]=clamp(Number(data.stats?.[k])||0,0,1e10);
    clean.guide=!!data.guide;
    clean.earned=clamp(Math.floor(data.earned??data.bank)||0,0,1200);
    clean.seen=Array.isArray(data.seen)?data.seen.filter(s=>Object.hasOwn(AstraFoes.names,s)):[];
    clean.bank=clamp(Math.floor(data.bank)||0,0,clean.earned);
    return clean;
  }
  let volatile=false;
  const memory=new Map();
  function read(k){
    if(memory.has(k))return memory.get(k);
    try{return localStorage.getItem(prefix+k)}catch{volatile=true;return null}
  }
  function write(k,v){
    memory.set(k,v);
    try{if(v===null)localStorage.removeItem(prefix+k);else localStorage.setItem(prefix+k,v);return true}
    catch{volatile=true;return false}
  }
  function safelyLoad(){
    for(const key of ['profile','backup']){
      const raw=read(key);if(!raw)continue;
      try{return normalize(JSON.parse(raw))}catch{}
    }
    return blank()
  }
  let profile=safelyLoad();
  const checkpoint=practice=>practice?'sim':'flight';
  function save(){
    const old=read('profile');
    if(old){try{normalize(JSON.parse(old));write('backup',old)}catch{}}
    return write('profile',JSON.stringify(profile));
  }
  const spend=l=>l+1;
  const level=key=>profile.tech[key]||0;
  function buy(key){
    if(!Object.hasOwn(masters,key)||level(key)>=5||profile.bank<spend(level(key)))return false;
    profile.bank-=spend(level(key));profile.tech[key]=level(key)+1;save();return true
  }
  function refund(){
    profile.bank=profile.earned;profile.tech={};save();
  }
  function seal(game){
    const id=game.mission.id, before=profile.records[id];
    const stars=1+(game.p.hp/game.p.maxHp>=.55?1:0)+(game.topCombo>=8||game.stats.hurt<35?1:0);
    const score=Math.round(game.score*game.mode.bonus);
    const bonus=game.practice?0:(!before?2+(game.last&&game.mission.boss?2:0):0)+Math.max(0,stars-(before?.stars||0));
    write(checkpoint(game.practice),null);
    if(!game.practice){
      profile.earned+=bonus;profile.bank+=bonus;
      profile.records[id]={stars:Math.max(before?.stars||0,stars),score:Math.max(score,before?.score||0),time:Math.min(before?.time||Infinity,game.t),weapon:game.variant};
      profile.stats.kills+=game.totalKills;profile.stats.time+=game.t;profile.stats.score+=score;profile.stats.missions++;
      save();
    }
    return {stars,score,bonus,first:!before&&!game.practice};
  }
  function suspend(game){
    if(!game||!['battle','upgrade','transit','jump'].includes(game.flight))return false;
    const data=game.state();
    data.mission={id:data.mission.id};delete data.stage;delete data.sector;delete data.mode;
    return write(checkpoint(game.practice),JSON.stringify({version:edition,data}))
  }
  function resume(practice,emit){
    try{
      const slot=JSON.parse(read(checkpoint(practice)));
      if(!slot||slot.version!==edition||!!slot.data.practice!==practice)return null;
      return Flight.restore(slot.data,emit)
    }catch{return null}
  }
  function summary(practice){
    const g=resume(practice,()=>{});return g?{id:g.mission.id,index:g.index,time:g.t,variant:g.variant,difficulty:g.difficulty}:null
  }
  function unlocked(){
    let next=0;while(next<AstraCampaign.missions.length-1&&profile.records[next])next++;
    return next;
  }
  function dump(){
    return JSON.stringify({schema:'ASTRA-flight',version:edition,profile,slots:[false,true].map(practice=>JSON.parse(read(checkpoint(practice))||'null'))},null,2)
  }
  function importSave(text){
    const data=JSON.parse(text);
    if(data.schema!=='ASTRA-flight'||data.version>edition)throw Error('请选择归航灯链存档');
    const next=normalize(data.profile);
    const raw=[false,true].map((p,i)=>{
      const slot=data.slots?.[i];
      if(!slot)return null;
      if(slot.version!==edition||!!slot.data.practice!==p||!Flight.restore(slot.data,()=>{}))throw Error('航段损坏，保留现有进度');
      return JSON.stringify(slot)
    });
    profile=next;save();raw.forEach((r,i)=>write(checkpoint(i===1),r));
  }
  globalThis.AstraSave={save,buy,refund,seal,suspend,resume,summary,unlocked,dump,importSave,
    clear(practice){write(checkpoint(practice),null)},
    get data(){return profile},get volatile(){return volatile}};
})();
