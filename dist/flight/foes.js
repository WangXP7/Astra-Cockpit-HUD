(() => {
  'use strict';
  const {clamp,distance,segmentDistance}=YiQiCore,TAU=Math.PI*2;
  const catalog={
    scout:['斥候',40,42,68,3.7],lancer:['穿刺艇',58,52,50,4.5],gunner:['炮艇',73,61,40,3.8],
    splitter:['分裂艇',64,54,61,4.4],warden:['护卫舰',91,68,43,4.8],mine:['水雷',29,43,47,2],
    carrier:['母舰',109,77,33,5.9],weaver:['编织者',69,56,58,4.4],
    leviathan:['鲸骨级',1400,205,62,3.9],citadel:['堡垒级',1610,219,45,4.5],oracle:['先知级',1340,196,70,3.8]
  };
  const names=Object.fromEntries(Object.entries(catalog).map(([k,v])=>[k,v[0]]));
  const aim=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
  function spawn(g,kind,x,y,extra={}){
    const [name,base,size,speed,cd]=catalog[kind],scale=g.mode.health*(1+.019*g.sector.id);
    const max=Math.ceil((extra.task==='anchor'?130:base)*scale*(extra.elite?2.05:1));
    const e={id:++g.serial,kind,x,y,sx:x,sy:y,kx:0,ky:0,hp:max,max,age:0,hit:0,cd,speed,
      size:size*(extra.elite?1.24:1),r:size*(extra.elite?.48:.38),
      gun:.9+g.random()*1.55,stun:0,rot:Math.PI,phase:1,mode:0,dashTime:0,alert:0,contact:0,
      side:g.random()<.5?-1:1,offset:g.random()*TAU,...extra};
    if(extra.boss){e.gun=.94;e.r=size*.39;e.y=Math.max(e.y,146);e.phaseAge=0}
    if(extra.elite&&!extra.task)e.trait=['bastion','siphon','volley'][(g.sector.id+g.index+g.sent)%3];
    if(e.task==='runner')e.gun=2;
    if(e.task==='ordnance')e.fixed=true;
    if(g.scanLeft>0)e.gun+=.15;
    g.enemies.push(e);
    if(e.elite||e.boss){
      g.stats.firstElite??=g.t;
      const prefix={bastion:'偏转盾',siphon:'汲能',volley:'散射'};
      g.notice(e.boss?'首领接入 · '+g.mission.bossName:'精英 · '+(prefix[e.trait]||'')+name,2.15);g.sound('elite',x);
      g.effect('warning',x,y,{radius:e.r*2.3,color:'#ffae54'});
    }
    return e;
  }
  function waves(g,dt){
    const list=g.stage.enemies;
    const n=g.sent,len=list.length;
    if(n>=len){
      if(g.rule==='boss'&&!g.bossSent&&!g.enemies.some(e=>e.hp>0)){
        g.bossSent=true;spawn(g,g.mission.boss,600,93,{boss:true});
      }
      return;
    }
    g.spawnClock-=dt;
    const count=g.enemies.reduce((n,e)=>n+(!e.task&&!e.spawned&&e.hp>0?1:0),0);
    if(g.spawnClock>0||count>=8+Math.floor(g.sector.id/3)||g.enemies.length>=22){
      if(!count&&g.spawnClock>.62)g.spawnClock=.62;
      return;
    }
    const first=g.mission.id===0;
    const formation=g.stage.formations?.[Math.floor(n/6)]||g.stage.formation;
    let x=600,y=45;
    const dir=n%2?1:-1,pos=n%6,edge=g.random()<.5;
    switch(formation){
      case 'fan':x=600+dir*(80+Math.floor(pos/2)*158);break;
      case 'wedge':x=600+dir*(26+Math.floor(pos/2)*104);y=58+25*(2-Math.floor(pos/2));break;
      case 'pincer':x=dir>0?1140:60;y=90+g.random()*240;break;
      case 'line':x=160+178*pos;break;
      case 'spiral':x=600+462*Math.cos(n*1.4);y=125+Math.sin(n*1.4)*78;break;
      case 'cross':x=pos<2?600+dir*315:600+dir*530;y=pos<2?50:84+pos*51;break;
    }
    x+=g.random()*42-21;
    if(distance({x,y},g.p)<245){x=x>600?135:1065;y=70}
    if(first&&!n&&g.index===0){x=565;y=233}
    const elite=g.stage.elite&&(n===Math.floor(len*.56)||len>28&&n===len-2);
    const e=spawn(g,list[n],x,y,{elite,formation,side:dir});
    if(first&&n<3&&!g.index)e.gun+=1.25;
    if(!first&&formation==='cross'&&edge)e.gun+=.53;
    g.sent++;
    // Launch two flanks together. Solo arrivals made the lance suppress every warning.
    const group=first?2:3+(g.sector.id>=4?1:0)+(g.sector.id>=9?1:0);
    const intro=first&&g.index===0;
    const tail=(n+(intro?0:1))%group===0;
    const interval=first?1.73:1.82-.024*g.sector.id;
    g.spawnClock=(intro&&n===0?1.45:tail?group*interval-.36*(group-1):.36)/g.mode.pressure;
  }
  const movingSource=(g,a)=>a.source&&g.enemies.some(e=>e.hp>0&&e.id===a.source);
  function warn(g,owner,type,tx,ty,width,secs,damage,props={}){
    const time=secs*(g.difficulty==='story'?1.28:g.difficulty==='ace'?.93:1);
    g.stats.firstThreat??=g.t;
    const a={type,x:owner.x,y:owner.y,tx,ty,width,amount:damage,time,max:time,source:owner.id??null,...props};
    g.threats.push(a);if(type!=='burst')g.sound('warn',type==='blast'?tx:owner.x);return a
  }
  function bullet(g,e,angle,speed,amount,r=5,color='#ff8755'){
    if(g.ordnance.length>=165)return;
    const v=speed*g.mode.speed;
    g.ordnance.push({x:e.x,y:e.y,r,vx:v*Math.cos(angle),vy:v*Math.sin(angle),amount,color,
      source:names[e.kind]||'轨道炮',life:8});
  }
  function spray(g,e,angle,count,spread,speed,dmg,r=5,color){
    for(let i=0;i<count;i++)bullet(g,e,angle+(i-(count-1)*.5)*spread,speed,dmg,r,color)
  }
  function wave(g,e,count,offset,speed,dmg,color){
    for(let i=0;i<count;i++)bullet(g,e,offset+i*TAU/count,speed,dmg,6,color)
  }
  function mineBlast(g,e){
    warn(g,e,'blast',e.x,e.y,e.task?145:97,.94,24,{source:null,label:'地雷'});
    // warn() owns the audio cue.
  }
  function aimLine(g,e,point,type,width,time,dmg){
    const angle=aim(e,point),length=1660;
    const a=warn(g,e,type,e.x+Math.cos(angle)*length,e.y+Math.sin(angle)*length,width,time,dmg);
    e.alert=a.time;e.rot=angle+Math.PI/2;
  }
  const modules={leviathan:['推进鳍','lancer'],citadel:['堡垒副炮','gunner'],oracle:['折光镜','weaver']};
  function mount(g,e){
    const [name,model]=modules[e.kind];
    const count=e.phase===2?2:3;
    e.modules=count;g.p.lock=0;
    const rad=e.kind==='citadel'?182:154;
    for(let i=0;i<count;i++){
      const angle=i*Math.PI/(count-1);
      const hp=Math.round((e.phase===2?184:213)*g.mode.health*(1+.024*g.sector.id));
      const unit=spawn(g,model,clamp(e.x+rad*Math.cos(angle),45,1155),e.y+42,{
        task:'module',parent:e.id,port:i,ports:count,angle,arm:rad,r:24,size:62,hp,max:hp,gun:.9+i*.45,fixed:true
      });
      unit.rot=aim(unit,g.p)+Math.PI/2;
    }
    g.notice('第 '+e.phase+' 阶段 · 击破'+name+'解除减伤',2.15);
  }
  function subsystem(g,e){
    const parent=g.boss;
    if(!parent||parent.id!==e.parent){e.hp=0;return}
    const swing=Math.sin(parent.age*.97)*.36;
    const a=e.angle+swing;
    const x=clamp(parent.x+Math.cos(a)*e.arm,45,1155);
    const y=clamp(parent.y+Math.sin(a)*126+52,43,670);
    e.x=x;e.y=y;e.rot=aim(e,g.p)+Math.PI/2;
    if(e.alert>0)return;
    if(e.gun<=0){
      const base=aim(e,g.p);
      if(parent.kind==='citadel')aimLine(g,e,g.p,'beam',9,1.23,12);
      else if(parent.kind==='oracle')warn(g,e,'blast',g.p.x+(e.port-1)*80,g.p.y,65,1.46,13);
      else spray(g,e,base,3,.2,178,9,5,'#ffa871');
      e.gun=(3.7-.14*parent.phase)/g.mode.pressure;
    }
  }
  function bossAct(g,e){
    const phase=e.hp/e.max>.670001?1:e.hp/e.max>.340001?2:3;
    if(phase>e.phase){
      e.phase=phase;e.phaseAge=0;g.sound('elite',e.x);
      g.effect('ring',e.x,e.y,{color:'#ffc290',radius:246});
      g.ordnance.length=0;e.gun=.88;e.alert=0;
      e.dashTime=0;e.y=clamp(e.y,70,495);
      g.threats=g.threats.filter(a=>a.source!==e.id);
      mount(g,e)
    }
    if(e.gun>0||e.alert>0||e.dashTime>0)return;
    const k=e.mode++%4,d=g.sector.id,step=phase;
    e.gun=((e.cd-.42*(step-1)-.034*d)*.83)/g.mode.pressure;
    if(e.kind==='leviathan'){
      if((k===0||k===3)&&!e.modules)aimLine(g,e,g.p,'rush',60,1.34,28);
      else if(k===0||k===3)wave(g,e,9+step,e.age*.61,135,10,'#ff9c66');
      if(k===1)wave(g,e,10+step*3,e.age*.4,130+9*step,12);
      if(k===2)spray(g,e,aim(e,g.p),5+2*step,.16,235,13,8);
    }else if(e.kind==='citadel'){
      if(k%2===0){
        for(let i=-1;i<=step-1;i++){
          const x=clamp(g.p.x+i*195,40,1160);
          warn(g,e,'beam',x,730,23,1.45,28,{x,y:0});
        }
      }else{
        wave(g,e,13+step*3,e.age*.21,126+step*11,13,'#ffbf60');
        if(k===3&&g.enemies.length<6)spawn(g,'gunner',190+g.random()*850,76,{spawned:true})
      }
    }else{
      if(k===0||k===3){
        warn(g,e,'blast',g.p.x,g.p.y,114,1.26,26);
        for(let i=0;i<step+2;i++)warn(g,e,'blast',110+g.random()*970,105+g.random()*510,76,1.5+i*.07,21);
      }else{wave(g,e,13+step*3,e.age*.87,148,14,'#ff76c1');spray(g,e,aim(e,g.p),3+step,.24,205,10,7,'#ff90cb')}
    }
    if(d>=6&&k===1)warn(g,e,'blast',g.p.x,g.p.y,96,1.4,23);
  }
  function updateEnemy(g,e,dt){
    if(e.hp<=0||e.escaped)return;
    for(const k of ['hit','gun','alert','stun','contact'])e[k]=Math.max(0,e[k]-dt);
    e.age+=dt;
    if(e.boss)e.phaseAge=(e.phaseAge||0)+dt;
    if(e.task==='module'){subsystem(g,e);return}
    if(e.trait==='siphon'&&!g.scanLeft&&distance(g.p,e)<236&&g.p.barrier<=0)g.p.energy=Math.max(0,g.p.energy-dt*7.5);
    const ally=g.obj?.ally,point=ally&&e.id%3!==1?ally:g.p;
    const a=aim(e,point),d=distance(e,point);
    const speed=e.speed*(e.elite?1.23:1)*g.mode.speed*(g.scanLeft>0&&!e.boss?.66:1);
    if(e.dashTime>0){
      e.dashTime-=dt;e.x+=e.dx*dt;e.y+=e.dy*dt;
      if(e.x<22||e.x>1178||e.y<30||e.y>690){e.dashTime=0;e.x=clamp(e.x,35,1165);e.y=clamp(e.y,44,675)}
    }else if(e.task==='runner'){
      e.y+=dt*30*g.mode.speed*(g.scanLeft>0?.65:1);
      e.x=clamp(e.sx+Math.sin(e.age*1.6)*32,26,1174);
    }else if(!e.fixed&&!e.stun&&!e.alert){
      if(e.boss){
        const homeX=600+Math.sin(e.age*(e.kind==='oracle'?.83:.5))*340;
        const homeY=188+Math.sin(e.age*.79+e.offset)*31;
        e.x+=(homeX-e.x)*dt*.76;e.y+=(homeY-e.y)*dt*1.11;e.rot=Math.PI+Math.sin(e.age)*.14
      }else{
        const safe={scout:188,lancer:301,gunner:408,splitter:154,warden:277,mine:4,carrier:365,weaver:262}[e.kind];
        const factor=clamp((d-safe)/85,-.75,1);
        const slide=(e.kind==='weaver'?1.6*Math.sin(e.age*1.7):e.kind==='mine'?0:.45)*e.side;
        e.x+=dt*speed*(Math.cos(a)*factor-Math.sin(a)*slide);
        e.y+=dt*speed*(Math.sin(a)*factor+Math.cos(a)*slide);
        if(d>g.range*.88&&e.y<130)e.y+=dt*36;
        e.rot=a+Math.PI/2;
      }
      e.x=clamp(e.x,32,1168);e.y=clamp(e.y,39,679);
    }
    if(!e.fixed&&!e.boss){
      e.x=clamp(e.x+e.kx*dt,25,1175);e.y=clamp(e.y+e.ky*dt,20,e.task==='runner'?710:680);
      e.kx*=Math.exp(-dt*6);e.ky*=Math.exp(-dt*6);
    }
    if(!e.contact){
      for(const unit of [g.p,ally]){
        if(!unit||distance(e,unit)>unit.r+e.r)continue;
        if(e.kind==='mine'&&!e.task){e.hp=0;mineBlast(g,e);return}
        g.hurt(e.boss?30:17,names[e.kind],unit!==g.p);e.contact=.88;
        if(!e.boss&&!e.fixed){const b=aim(unit,e);e.kx=310*Math.cos(b);e.ky=310*Math.sin(b)}
      }
    }
    if(e.boss){bossAct(g,e);return}
    if(e.stun||e.alert||e.dashTime>0||e.gun>0||e.kind==='mine'||e.task==='anchor')return;
    e.gun=(e.cd+g.random()*.66)*(e.elite?.75:1)/g.mode.pressure;
    const harm=e.elite?16:12;
    if(e.trait==='volley'&&!g.scanLeft)spray(g,e,a,4,.39,142,9,5,'#ffb86c');
    switch(e.kind){
      case 'lancer':aimLine(g,e,point,'rush',21,1.11,21);break;
      case 'gunner':aimLine(g,e,point,'beam',11,1.24,18);break;
      case 'warden':wave(g,e,9,e.age*.2,145,harm,'#ff647a');break;
      case 'weaver':warn(g,e,'blast',point.x,point.y,88,1.34,17);break;
      case 'splitter':spray(g,e,a,3,.39,166,harm,5,'#ff99ce');break;
      case 'carrier':
        if(e.mode++%2===0&&g.enemies.length<15)spawn(g,'scout',e.x,e.y,{spawned:true,hp:22,max:22,r:14,size:34});
        else spray(g,e,a,5,.22,175,harm,6);
        break;
      default:spray(g,e,a,e.elite?3:1,.28,207,harm,6);
    }
  }
  const rushSpeed=810,rushDuration=.85;
  // Show the moving origin, full contact radius and first boundary the charge will reach.
  function trajectory(g,a){
    if(a.type!=='rush')return a;
    const unit=g.enemies.find(e=>e.id===a.source&&e.hp>0);
    if(!unit)return null;
    const theta=Math.atan2(a.ty-a.y,a.tx-a.x),dx=Math.cos(theta),dy=Math.sin(theta);
    const edge=(v,dir,min,max)=>dir>0?(max-v)/dir:dir<0?(min-v)/dir:Infinity;
    const len=Math.max(0,Math.min(rushSpeed*rushDuration,edge(unit.x,dx,22,1178),edge(unit.y,dy,30,690)));
    return {...a,x:unit.x,y:unit.y,width:unit.r,tx:unit.x+len*dx,ty:unit.y+len*dy}
  }
  function threats(g,dt){
    for(const a of g.threats){
      if(a.source&&!movingSource(g,a)){a.time=-1;continue}
      a.time-=dt;if(a.time>0)continue;
      const e=g.enemies.find(i=>i.id===a.source);
      if(a.type==='rush'){
        if(e){
          e.dashTime=rushDuration;const angle=Math.atan2(a.ty-a.y,a.tx-a.x);
          e.dx=Math.cos(angle)*rushSpeed;e.dy=Math.sin(angle)*rushSpeed;e.rot=angle+Math.PI/2;e.stun=.3;
          g.effect('dash',e.x,e.y,{tx:e.x+.45*e.dx,ty:e.y+.45*e.dy,color:'#ff7544',radius:e.r*.4});
        }
      }else{
        const beam=a.type==='beam',end={x:a.tx,y:a.ty};
        if(beam)g.effect('beam',a.x,a.y,{tx:a.tx,ty:a.ty,radius:a.width*2,color:a.color||'#ff7948'});
        else g.effect('boom',a.tx,a.ty,{radius:a.width,color:a.color||'#ff7955'});
        for(const unit of [g.p,g.obj?.ally]){
          if(!unit)continue;
          const d=beam?segmentDistance(unit,a,end):distance(unit,end);
          if(d<=a.width+unit.r)g.hurt(a.amount,a.label||(beam?'高能射线':'爆破弹'),unit!==g.p);
          else if(unit===g.p&&d<=a.width+unit.r+22)g.stats.closeCalls++;
        }
      }
    }
    g.threats=g.threats.filter(a=>a.time>0);
  }
  function update(g,dt){
    for(const e of [...g.enemies])updateEnemy(g,e,dt);
    threats(g,dt);
    for(const b of g.ordnance){
      b.x+=dt*b.vx;b.y+=dt*b.vy;b.life-=dt;
      if(b.x<0||b.y<0||b.x>1200||b.y>720)b.life=0;
      for(const u of [g.p,g.obj?.ally]){
        if(!u||b.life<=0)continue;
        if(distance(b,u)<b.r+(u===g.p&&u.barrier>0?45:u.r)){g.hurt(b.amount,b.source,u!==g.p);b.life=0}
      }
    }
    g.ordnance=g.ordnance.filter(b=>b.life>0);
    if(globalThis.YiQiWeather)YiQiWeather.update(g,dt);
  }
  globalThis.YiQiFoes={names,spawn,waves,update,mineBlast,warn,modules,trajectory}
})();
