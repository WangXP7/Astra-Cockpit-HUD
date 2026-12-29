/* ASTRA · 固定步长模拟。数值和输入全部采用逻辑场地坐标。 */
(() => {
  'use strict';
  const { missions, sectors } = globalThis.AstraCampaign;
  globalThis.AstraVoyages?.install();
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const modes = {
    story:  { health: .76, harm: .54, speed: .78, pressure: .92, bonus: .85, label: '探索' },
    normal: { health: 1, harm: 1, speed: 1, pressure: 1, bonus: 1, label: '标准' },
    ace:    { health: 1.13, harm: 1.28, speed: 1.18, pressure: 1.17, bonus: 1.4, label: '王牌' }
  };
  const power = {
    balanced: {name:'均衡',split:[40,35,25],speed:1,regen:1,damage:1,charge:1},
    cruise: {name:'巡航',split:[65,25,10],speed:1.34,regen:.8,damage:.78,charge:1.35},
    combat: {name:'火控',split:[22,28,50],speed:.91,regen:.71,damage:1.36,charge:.85},
    guard: {name:'护盾',split:[25,60,15],speed:.95,regen:1.96,damage:.87,charge:.95}
  };
  const guns = [
    {name:'双轨速射',en:'TWIN RAIL',cd:.205,damage:8.6,color:'#6bf5ff',desc:'高速交替开火，适合换靶与精准截击。'},
    {name:'日冕光矛',en:'SOL LANCE',cd:.68,damage:29.5,color:'#ffb65a',desc:'瞬发贯穿一条射线，横移让敌群排成一线。'},
    {name:'星簇飞弹',en:'STAR SWARM',cd:.79,damage:16,color:'#cd9bff',desc:'两枚制导弹追击同一目标，爆炸波及邻机。'}
  ];
  const skills = {
    scan:   {name:'扫描',key:'R',cost:0,cd:5.5,color:'#6ee7f1',tip:'全场标记 4 秒，易伤 30% 并减速，靠近信标时校准。'},
    pulse:  {name:'脉冲',key:'Q',cost:24,cd:5.4,color:'#56dffa',tip:'击退 270 范围内的敌机并摧毁炮弹。命中标记者触发连锁。'},
    shield: {name:'屏障',key:'E',cost:25,cd:9,color:'#7ef0bf',tip:'拦截伤害 2.6 秒，保护邻近友舰，格挡时补充护盾。'},
    dash:   {name:'相移',key:'空格',cost:10,cd:2.9,color:'#ffbf73',tip:'沿移动方向突进，短暂无敌并切割沿途敌人。'},
    drone:  {name:'僚机',key:'C',cost:34,cd:16,color:'#c59afa',tip:'呼叫无人机协同射击 10 秒，优先追击锁定目标。'}
  };
  const upgrades = {
    fire:    ['膛压增幅','武器伤害提高 18%，同时增强僚机。','attack',4],
    rate:    ['循环供弹','主武器射速提高 15%。','attack',3],
    echo:    ['共振电网','每次主炮命中标记者，向附近敌人传递 45% 伤害。','attack',2],
    scope:   ['长距阵列','射程增加 140，扫描持续时间增加 1.5 秒。','scan',2],
    shatter: ['深层标记','扫描额外增伤 24%，脉冲连锁伤害提高 16 点。','scan',3],
    arc:     ['冲击阵列','脉冲半径增加 65，伤害增加 28，冷却缩短 0.5 秒。','pulse',3],
    wall:    ['反射镀层','屏障格挡会反击最近目标，持续时间增加 0.7 秒。','shield',2],
    repair:  ['补给协议','立刻修复 28 船体，后续每 6 次击毁修复 3 点。','shield',3],
    armor:   ['自愈护舷','护盾上限增加 22，立即回满，恢复速度提高 25%。','shield',3],
    blink:   ['离子尾迹','相移距离增加 35，切割增伤 30，冷却缩短 0.45 秒。','dash',3],
    ghost:   ['相位回充','相移穿过敌舰时返还 12 能量并释放一次小型脉冲。','dash',1],
    wing:    ['伴飞编队','增加一架僚机，延长出击 2 秒。','drone',2],
    relay:   ['战术中继','僚机伤害提高 35%，出击时同步标记全部敌人。','drone',2],
    cell:    ['反物质电池','回充速度增加 30%，能量上限增加 15 并充满。','power',3],
    sail:    ['磁引擎','移速提高 12%，吸取修复和电池的范围增加 80。','power',2],
    critical:['靶心猎手','对精英和首领的伤害提高 32%。','attack',2]
  };
  // A pair becomes a passive once both components have been installed this mission.
  const links=[
    {key:'breach',name:'裂解齐射',parts:['rate','scope'],icon:'attack',text:'每 5 次主炮开火，在当前目标处额外引爆 95 范围的 28 点伤害。'},
    {key:'flux',name:'回流电弧',parts:['arc','shatter'],icon:'pulse',text:'脉冲击中被标记的敌机，每艘返还 5 能量，每次至多返还 20。'},
    {key:'aegis',name:'折射护幕',parts:['armor','wall'],icon:'shield',text:'屏障结束时击散 230 范围的炮弹，每枚补充 6 护盾。'},
    {key:'comet',name:'彗尾追猎',parts:['blink','ghost'],icon:'dash',text:'相移命中会清除路径两侧 55 范围内的炮弹，并使僚机冷却缩短 4 秒。'},
    {key:'triad',name:'镜像机群',parts:['wing','relay'],icon:'drone',text:'僚机出击期间每次扫描会让每架僚机发射一枚追踪弹。'}
  ];
  const linked=(g,k)=>links.find(l=>l.key===k)?.parts.every(x=>g.up[x]>0);
  const masters = {
    hull:['骨架','船体上限 +8'], reactor:['反应堆','每秒回能 +0.4'], rail:['校靶','武器伤害 +3%'],
    field:['力场','护盾上限 +4'], wing:['中继','僚机持续 +0.5 秒'], lens:['透镜','扫描标记 +0.3 秒']
  };
  function segmentDistance(p,a,b) {
    const dx=b.x-a.x, dy=b.y-a.y;
    const u=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
    return Math.hypot(p.x-a.x-u*dx,p.y-a.y-u*dy);
  }
  class Flight {
    constructor(config={},emit=()=>{}) {
      this.emit=emit;
      const id=Number.isInteger(config.id)&&missions[config.id]?config.id:0;
      this.mission=missions[id];this.sector=sectors[this.mission.sector];
      this.difficulty=Object.hasOwn(modes,config.difficulty)?config.difficulty:'normal';
      this.mode=modes[this.difficulty];
      this.practice=!!config.practice;this.simStart=0;this.rerolls=2;
      this.drill=this.practice&&!!config.drill;this.maneuvers={};this.route={};
      this.variant=clamp(Math.trunc(config.variant)||0,0,2);
      this.tech=Object.fromEntries(Object.keys(masters).map(k=>[k,clamp(Math.trunc(config.tech?.[k])||0,0,5)]));
      this.seed=(config.seed||((id+2)*99497))>>>0;
      this.t=0;this.serial=0;this.index=0;
      this.level=1;this.xp=0;this.need=3;this.totalKills=0;this.score=0;
      this.up={};this.stats={firstMove:null,firstKill:null,firstLevel:null,firstThreat:null,
        firstElite:null,shots:0,hits:0,hurt:0,peak:0,picks:[],casts:{},times:[],closeCalls:0};
      this.combo=0;this.comboClock=0;this.topCombo=0;this.flight='battle';this.offer=[];
      const hp=110+8*this.tech.hull, shield=52+4*this.tech.field;
      this.p={x:600,y:536,vx:0,vy:0,r:13,hp,maxHp:hp,shield,maxShield:shield,energy:100,maxEnergy:100,
        throttle:64,power:'balanced',assist:!!config.assist,gun:0,cool:{scan:0,pulse:0,shield:0,dash:0,drone:0},
        barrier:0,ghost:0,regen:0,hit:0,drones:0,wingGun:0,lock:0,dirX:0,dirY:-1};
      this.danger=0;this.noticeTime=0;this.message='';this.reason='';
      this.initStage();
    }
    random(){this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;return this.seed/4294967296}
    effect(type,x,y,options={}) {this.emit({type,x,y,...options})}
    sound(name,x=600) {this.emit({type:'sound',name,pan:clamp((x-600)/560,-1,1)})}
    notice(text,duration=2.1) {this.message=text;this.noticeTime=duration;this.emit({type:'notice',text})}
    initStage(){
      const {mission:m,index}=this;
      this.time=0;this.stage=this.stageAt(index);this.last=index===m.stages.length-1;
      this.rule=this.stage.rule||(m.rule==='boss'&&!this.last?'hunt':m.rule);
      this.kills=0;this.sent=0;this.spawnClock=0;this.cleared=false;this.bossSent=false;
      this.enemies=[];this.bullets=[];this.ordnance=[];this.drops=[];this.threats=[];this.hazards=[];
      this.zoneClock=4.7;this.scanLeft=0;this.jumpClock=0;this.lockHint=0;
      this.p.x=600;this.p.y=535;this.p.vx=this.p.vy=this.p.lock=this.p.gun=this.p.drones=0;
      this.p.gun=.32;this.p.ghost=1.35;this.p.barrier=0;this.p.shield=this.p.maxShield;this.p.regen=0;
      this.p.energy=this.p.maxEnergy;this.p.hp=Math.min(this.p.hp+12,this.p.maxHp);
      for(const k in this.p.cool)this.p.cool[k]=0;
      this.flight='battle';this.combo=0;
      AstraObjectives.init(this);this.emit({type:'stage'});
    }
    stageAt(i){return this.mission.voyage?AstraVoyages.stage(this,i):this.mission.stages[i]}
    get fork(){return !!this.stage.choices&&this.route[this.index]===undefined}
    decide(side){
      if(this.flight!=='transit'||!this.fork)return false;
      return AstraVoyages.decide(this,this.index,side)
    }
    spawn(kind,x,y,extra={}) {return AstraFoes.spawn(this,kind,x,y,extra)}
    get range(){return (this.stage.hazard==='fog'&&this.scanLeft<=0?470:750)+(this.up.scope||0)*140}
    get boost(){return (1+.18*(this.up.fire||0)+.03*this.tech.rail)*power[this.p.power].damage}
    get weapon(){return guns[this.variant]}
    get speed(){return (153+this.p.throttle*2.45)*(1+.12*(this.up.sail||0))*power[this.p.power].speed}
    get boss(){return this.enemies.find(e=>e.boss&&e.hp>0)}
    get objective(){return AstraObjectives.target(this)}
    get hint(){return AstraObjectives.hint(this)}
    duration(key){
      return skills[key].cd-(key==='dash'?.45*(this.up.blink||0):key==='pulse'?.5*(this.up.arc||0):0)
    }
    maneuver(k,name){
      this.maneuvers[k]=(this.maneuvers[k]||0)+1;
      this.score+=160;this.notice(name+' · +160',1.2);this.sound('pickup',this.p.x)
    }
    fail(reason){
      if(this.flight!=='battle')return;
      this.flight='defeat';this.reason=reason;
      this.effect('boom',this.p.x,this.p.y,{radius:95,color:'#ff8e4f'});this.sound('lose');this.emit({type:'defeat'})
    }
    finishStage(){
      if(this.flight!=='battle')return;
      this.stats.times.push(+this.time.toFixed(2));this.score+=800;
      this.flight=this.last||this.drill?'victory':'transit';
      this.sound(this.flight==='victory'?'win':'jump');this.emit({type:this.flight});
    }
    jump(){
      if(this.flight!=='transit'||this.fork)return false;
      this.flight='jump';this.jumpClock=.68;this.sound('jump');return true
    }
    pilotPower(key){
      if(!Object.hasOwn(power,key)||!['battle','transit'].includes(this.flight))return;
      this.p.power=key;this.notice(power[key].name+'供能 · '+power[key].split.join(' / '),1.1);this.sound('click')
    }
    lock(id){
      const list=this.enemies.filter(e=>!e.invulnerable&&!e.modules&&e.hp>0&&!e.escaped);
      const i=list.findIndex(e=>e.id===this.p.lock);
      const e=id?list.find(u=>u.id===id):list[i+1];
      this.p.lock=e&&this.p.lock!==e.id?e.id:0;
      this.sound('lock');this.notice(this.p.lock?'已锁定 · '+(e.task==='module'?AstraFoes.modules[this.boss.kind][0]:AstraFoes.names[e.kind]):'自动索敌',1.2)
    }
    choose(key){
      if(this.flight!=='upgrade'||!this.offer.includes(key))return false;
      const p=this.p;this.up[key]=(this.up[key]||0)+1;
      if(key==='armor'){p.maxShield+=22;p.shield=p.maxShield}
      if(key==='repair')p.hp=Math.min(p.maxHp,p.hp+28);
      if(key==='cell'){p.maxEnergy+=15;p.energy=p.maxEnergy}
      this.stats.picks.push(key);this.offer=[];this.flight='battle';this.notice(upgrades[key][0]+'  Lv.'+this.up[key],1.45);
      const pair=links.find(l=>l.parts.includes(key)&&linked(this,l.key)&&this.up[key]===1);
      if(pair){this.notice('联动上线 · '+pair.name,2.6);this.sound('level');this.effect('ring',p.x,p.y,{radius:160,color:'#ffca7d'})}
      this.sound('click');this.effect('heal',p.x,p.y,{radius:72});this.emit({type:'chosen'});return true
    }
    draft(exclude=[]){
      const pool=Object.keys(upgrades).filter(k=>(this.up[k]||0)<upgrades[k][3]&&!exclude.includes(k));
      if(pool.length<3)return false;
      this.offer=[];
      const first=this.level===2&&!exclude.length?['fire','arc','armor']:null;
      const partners=links.flatMap(l=>l.parts.filter((x,i)=>!this.up[x]&&this.up[l.parts[1-i]]&&pool.includes(x)));
      if(!first&&partners.length&&this.random()<.58){
        const next=partners[Math.floor(this.random()*partners.length)];
        this.offer.push(next);pool.splice(pool.indexOf(next),1);
      }
      while(this.offer.length<3)this.offer.push(first?first[this.offer.length]:pool.splice(Math.floor(this.random()*pool.length),1)[0]);
      return true
    }
    reroll(){
      if(this.flight!=='upgrade'||this.rerolls<=0||!this.draft(this.offer))return false;
      this.rerolls--;this.sound('scan');return true
    }
    levelCheck(){
      if(this.xp<this.need||this.flight!=='battle')return;
      this.xp-=this.need;this.level++;this.need=Math.min(42,3+Math.floor((this.level-1)*2.7));
      if(!this.draft()){this.p.hp=Math.min(this.p.hp+10,this.p.maxHp);return}
      this.stats.firstLevel??=this.t;this.flight='upgrade';this.sound('level');this.emit({type:'upgrade'})
    }
    tick(dt,input={}){
      if(this.flight==='jump'){
        if((this.jumpClock-=dt)<=0){this.index++;this.initStage()}
        return;
      }
      if(this.flight!=='battle')return;
      this.time+=dt;this.t+=dt;
      const p=this.p;
      this.noticeTime=Math.max(0,this.noticeTime-dt);
      this.scanLeft=Math.max(0,this.scanLeft-dt);this.danger=Math.max(0,this.danger-dt);
      if((this.comboClock-=dt)<=0)this.combo=0;
      for(const k in p.cool)p.cool[k]=Math.max(0,p.cool[k]-dt);
      const hadBarrier=p.barrier>0;
      for(const k of ['barrier','ghost','regen','hit','drones','wingGun','gun'])p[k]=Math.max(0,p[k]-dt);
      if(hadBarrier&&!p.barrier&&linked(this,'aegis')){
        const before=this.ordnance.length;
        this.ordnance=this.ordnance.filter(b=>distance(p,b)>230);
        p.shield=Math.min(p.maxShield,p.shield+6*(before-this.ordnance.length));
        this.effect('ring',p.x,p.y,{radius:230,color:'#78ffbe'});this.sound('shield',p.x)
      }
      p.energy=Math.min(p.maxEnergy,p.energy+dt*(6.25*(1+.3*(this.up.cell||0))+.4*this.tech.reactor)*power[p.power].charge);
      if(!p.regen)p.shield=Math.min(p.maxShield,p.shield+dt*5.4*power[p.power].regen*(1+.25*(this.up.armor||0)));
      AstraFoes.waves(this,dt);
      AstraWeapons.drive(this,input,dt);
      AstraFoes.update(this,dt);
      AstraWeapons.update(this,dt);
      this.stats.peak=Math.max(this.stats.peak,this.enemies.length);
      this.cleared=this.sent>=this.stage.enemies.length&&this.enemies.every(e=>e.hp<=0||e.escaped)&&(this.rule!=='boss'||this.bossSent);
      if(this.obj?.ally&&this.obj.ally.hp<=0)this.fail(this.rule==='defense'?'空间站失守':'阿特拉斯号被摧毁');
      if(this.flight!=='battle')return;
      const won=AstraObjectives.tick(this,dt);
      this.enemies=this.enemies.filter(e=>e.hp>0&&!e.escaped);
      if(!this.enemies.some(e=>e.id===p.lock))p.lock=0;
      if(won)this.finishStage();else this.levelCheck();
    }
    cast(key){return AstraWeapons.cast(this,key)}
    damage(e,amount,method){return AstraWeapons.damage(this,e,amount,method)}
    hurt(dmg,source,ally=false){AstraWeapons.hurt(this,dmg,source,ally)}
    state(){
      const {emit,...plain}=this;
      return JSON.parse(JSON.stringify(plain));
    }
    static restore(data,emit){
      if(!data||!missions[data.mission?.id]||!Number.isInteger(data.index)||!missions[data.mission.id].stages[data.index]||
         !['battle','transit','upgrade','jump'].includes(data.flight)||!Object.hasOwn(modes,data.difficulty)||
         !Object.hasOwn(power,data.p?.power)||!guns[data.variant]||!Number.isFinite(data.p?.x)||!data.p?.cool||!data.stats||
         !['enemies','bullets','ordnance','drops','threats','hazards','offer'].every(k=>Array.isArray(data[k])))return null;
      const game=new Flight({id:data.mission.id},()=>{});
      for(const k of Object.keys(game))if(k!=='emit'&&Object.hasOwn(data,k))game[k]=data[k];
      game.mission=missions[data.mission.id];game.stage=game.stageAt(game.index);
      game.last=game.index===game.mission.stages.length-1;
      game.rule=game.stage.rule||(game.mission.rule==='boss'&&!game.last?'hunt':game.mission.rule);
      game.sector=sectors[game.mission.sector];game.mode=modes[data.difficulty];game.emit=emit;
      return game;
    }
  }
  globalThis.AstraCore={Flight,modes,power,guns,skills,upgrades,masters,clamp,distance,segmentDistance,links,linked};
})();
