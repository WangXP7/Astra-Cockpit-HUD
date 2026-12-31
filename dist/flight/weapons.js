(() => {
  'use strict';
  const {clamp,distance,segmentDistance,skills,power,linked}=YiQiCore;
  function drive(g,input,dt){
    const p=g.p;let dx=input.x||0,dy=input.y||0;
    if(dx||dy)g.stats.firstMove??=g.t;
    if(!dx&&!dy&&p.assist){
      const point=g.objective;
      if(point&&distance(p,point)>15){dx=point.x-p.x;dy=point.y-p.y}
      else if(!point){
        const next=g.enemies.filter(e=>!e.invulnerable&&e.hp>0).sort((a,b)=>distance(p,a)-distance(p,b))[0];
        if(next&&distance(next,p)>g.range*.81){dx=next.x-p.x;dy=next.y-p.y}
      }
      const well=g.hazards.find(v=>v.type==='well');
      if(well&&distance(p,well)<140){
        const d=distance(p,well)||1,rx=(p.x-well.x)/d,ry=(p.y-well.y)/d;
        const side=rx*dy-ry*dx<0?-1:1;
        const wt=clamp(1-(d-70)/105,.38,1);
        dx=rx*wt-ry*.78*side;dy=ry*wt+rx*.78*side;
        if(!dx&&!dy)dx=1;
      }
    }
    let length=Math.hypot(dx,dy);
    if(length>1){dx/=length;dy/=length}
    if(length>.1){p.dirX=dx/Math.min(length,1);p.dirY=dy/Math.min(length,1)}
    const a=1-Math.exp(-dt*(g.stage.hazard==='ice'?5.6:19));
    p.vx+=(g.speed*dx-p.vx)*a;p.vy+=(g.speed*dy-p.vy)*a;
    p.x=clamp(p.x+p.vx*dt,35,1165);p.y=clamp(p.y+p.vy*dt,45,675);
  }
  function target(g,from,range){
    let best=null,weight=Infinity;
    for(const e of g.enemies){
      if(e.hp<=0||e.escaped||e.invulnerable)continue;
      const d=distance(from,e);
      if(d>range+e.r)continue;
      const value=d-(e.task==='module'&&e.id===g.p.lock?5000:e.task==='module'?4500:e.id===g.p.lock?4000:e.task==='runner'?1000+e.y:e.task?570:e.elite?90:e.dashTime?100:0);
      if(value<weight){weight=value;best=e}
    }
    return best
  }
  function projectile(g,from,to,kind,dmg,offset=0){
    const speed=kind==='missile'?555:1080;
    const angle=Math.atan2(to.y-from.y,to.x-from.x)+offset;
    g.bullets.push({x:from.x,y:from.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
      goal:to.id,kind,dmg,life:kind==='missile'?2.5:1.3});
  }
  function shoot(g,goal){
    const p=g.p, w=g.weapon,amount=g.boost*w.damage;
    p.gun=w.cd/(1+.15*(g.up.rate||0));g.stats.shots++;
    if(g.variant===1){
      const angle=Math.atan2(goal.y-p.y,goal.x-p.x),end={x:p.x+Math.cos(angle)*(g.range+100),y:p.y+Math.sin(angle)*(g.range+100)};
      g.effect('beam',p.x,p.y,{tx:end.x,ty:end.y,color:w.color,radius:6});
      for(const e of [...g.enemies])if(segmentDistance(e,p,end)<e.r+7)damage(g,e,amount,'gun');
    }else if(g.variant===2){
      projectile(g,p,goal,'missile',amount,.38);projectile(g,p,goal,'missile',amount,-.38);
    }else{
      const a=Math.atan2(goal.y-p.y,goal.x-p.x),side=(g.stats.shots%2?1:-1)*13;
      projectile(g,{x:p.x-Math.sin(a)*side,y:p.y+Math.cos(a)*side},goal,'rail',amount);
    }
    if(g.stats.shots%5===0&&linked(g,'breach')){
      g.effect('ring',goal.x,goal.y,{color:'#8deeff',radius:95});g.sound('chain',goal.x);
      for(const e of [...g.enemies])if(distance(e,goal)<=95+e.r)damage(g,e,28,'salvo');
    }
    g.sound(g.variant===1?'lanceShot':g.variant===2?'missileShot':'shot',p.x)
  }
  function hitChain(g,e,amount){
    let next=e;const done=new Set([e.id]);let count=0;
    while(count<2+(g.up.echo||0)){
      let nearest=null,d=255;
      for(const foe of g.enemies){
        if(foe.hp<=0||foe.invulnerable||done.has(foe.id))continue;
        const r=distance(foe,next);if(r<d){nearest=foe;d=r}
      }
      if(!nearest)break;
      g.effect('chain',next.x,next.y,{tx:nearest.x,ty:nearest.y,color:'#87eaff',radius:3});
      damage(g,nearest,amount,'chain');done.add(nearest.id);next=nearest;count++;
    }
    if(count>0)g.sound('chain',e.x)
  }
  function damage(g,e,amount,method='gun'){
    if(!e||e.hp<=0||e.invulnerable||e.escaped||!Number.isFinite(amount))return false;
    let dmg=amount;
    if(e.elite||e.boss)dmg*=1+(g.up.critical||0)*.32;
    if(g.scanLeft>0)dmg*=1.30+(g.up.shatter||0)*.24;
    if(!g.scanLeft&&!e.boss&&!e.task&&e.kind!=='warden'&&g.enemies.some(q=>q.kind==='warden'&&q.hp>0&&distance(e,q)<150))dmg*=.6;
    if(e.trait==='bastion'&&!g.scanLeft&&method!=='dash')dmg*=.56;
    if(e.boss){
      if(e.modules>0)dmg*=.14;
      // No invulnerable countdown. Destroying the mounted subsystems opens the next breach.
      const floor=e.phase===1?.67:e.phase===2?.34:0;
      const gate=e.max*(floor+(e.modules?.006:0));
      dmg=Math.min(dmg,Math.max(0,e.hp-gate));
      if(!dmg)return false;
    }
    e.hp=Math.max(0,e.hp-dmg);e.hit=.12;
    if(method==='gun')g.stats.hits++;
    g.effect('hit',e.x,e.y,{amount:dmg,kind:method,color:method==='chain'?'#6de8fa':g.weapon.color});
    if(e.hp<=0){
      if(e.task==='module'){
        const parent=g.boss;
        if(parent){
          parent.modules=Math.max(0,parent.modules-1);
          if(!parent.modules){
            g.p.lock=parent.id;g.notice('装甲解除 · 锁定核心',1.54);g.sound('lock',parent.x);
            g.effect('ring',parent.x,parent.y,{radius:184,color:'#82fcff'})
          }
        }
      }
      g.kills++;g.totalKills++;g.combo++;g.comboClock=3.65;g.topCombo=Math.max(g.topCombo,g.combo);
      g.stats.firstKill??=g.t;
      g.xp+=e.boss?12:e.elite?4:e.spawned?.5:1;
      g.score+=Math.round((e.boss?2600:e.elite?460:e.spawned?50:100)*(1+Math.min(g.combo-1,15)*.06));
      g.p.energy=Math.min(g.p.maxEnergy,g.p.energy+2);
      if(g.up.repair&&g.totalKills%6===0)g.p.hp=Math.min(g.p.maxHp,g.p.hp+3*g.up.repair);
      g.effect('boom',e.x,e.y,{radius:e.r*(e.boss?1.75:1.3),color:e.elite?'#ffd694':'#fc875f'});
      g.sound('boom',e.x);
      if(e.kind==='splitter'&&!e.spawned){
        for(const side of [-1,1])g.spawn('scout',clamp(e.x+side*29,31,1169),e.y,{spawned:true,hp:16,max:16,r:13,size:31});
      }
      if(e.kind==='mine'){
        if(e.task==='ordnance'&&method==='pulse'&&g.scanLeft>0){
          g.maneuver('disarm','静默拆雷');g.effect('ring',e.x,e.y,{radius:117,color:'#8affd6'})
        }else YiQiFoes.mineBlast(g,e)
      }
      if(e.elite||g.totalKills%7===0)g.drops.push({x:e.x,y:e.y,kind:e.elite||g.totalKills%14===0?'repair':'cell',life:10});
    }else if(method==='gun'&&g.stats.hits%2)g.sound('hit',e.x);
    if(method==='gun'&&g.up.echo&&g.scanLeft>0)hitChain(g,e,amount*.45*g.up.echo);
    return true;
  }
  function hurt(g,amount,src,ally=false){
    const p=g.p,h=ally?g.obj?.ally:p;
    if(!h||h.hp<=0||g.flight!=='battle')return;
    const shielded=p.barrier>0&&(!ally||distance(h,p)<226);
    if(shielded){
      p.shield=Math.min(p.maxShield,p.shield+4);g.effect('ring',h.x,h.y,{radius:60,color:'#80fddd'});
      if(g.up.wall)damage(g,target(g,h,g.range),18*g.up.wall,'reflect');
      return;
    }
    if(!ally&&(p.ghost>0||p.hit>0))return;
    const val=amount*g.mode.harm*(g.mission.id===0?.68:1);
    if(ally){
      h.hp=Math.max(0,h.hp-val);g.effect('hurt',h.x,h.y,{amount:val});return
    }
    const wasShielded=p.shield>0,loss=Math.max(0,val-p.shield);p.shield=Math.max(0,p.shield-val);
    p.hp=Math.max(0,p.hp-loss);p.hit=.36;p.regen=3.5;g.danger=.42;
    g.stats.hurt+=val;
    const broken=wasShielded&&p.shield<=0;
    g.sound(broken?'shieldBreak':loss?'hurt':'shieldHit',p.x);
    g.effect('hurt',p.x,p.y,{amount:val,color:loss?'#ff784a':'#55d4ff',hull:loss>0});
    if(broken)g.notice('护盾耗尽 · 使用屏障',1.35);
    if(p.hp<=0)g.fail(src+'击穿船体');
  }
  function arc(g,r,dmg,mini=false){
    const p=g.p;
    g.effect('ring',p.x,p.y,{radius:r,color:mini?'#ffc483':'#78faff'});
    g.ordnance=g.ordnance.filter(b=>distance(p,b)>r);
    const direct=[];
    for(const e of [...g.enemies]){
      if(distance(p,e)>r+e.r||e.hp<=0||e.invulnerable)continue;
      if(!e.fixed&&!e.boss){const d=Math.max(1,distance(p,e));e.kx=410*(e.x-p.x)/d;e.ky=410*(e.y-p.y)/d;e.stun=mini?.25:.72}
      if(damage(g,e,dmg,'pulse')&&g.scanLeft&&!mini)direct.push(e);
    }
    // A secondary arc must not detonate another mine hit by this same pulse.
    for(const e of direct)hitChain(g,e,28+16*(g.up.shatter||0));
    if(direct.length&&linked(g,'flux')){
      const amount=Math.min(20,direct.length*5);
      p.energy=Math.min(p.maxEnergy,p.energy+amount);g.notice('回流电弧 · 能量 +'+amount,1)
    }
  }
  function cast(g,key){
    const p=g.p,k=skills[key];if(!k||g.flight!=='battle')return false;
    if(p.cool[key]>.001){g.notice(k.name+'冷却中 · '+p.cool[key].toFixed(1)+' 秒',.8);return false}
    if(p.energy+1e-5<k.cost){g.notice('能量不足 · 需要 '+k.cost,.95);return false}
    p.cool[key]=g.duration(key);p.energy=Math.max(0,p.energy-k.cost);g.sound(key,p.x);
    g.stats.casts[key]=(g.stats.casts[key]||0)+1;
    if(key==='scan'){
      g.scanLeft=4+1.5*(g.up.scope||0)+.3*g.tech.lens;
      g.effect('scan',p.x,p.y,{radius:1280,color:'#75e6fa'});
      if(p.drones&&linked(g,'triad')){
        const enemy=target(g,p,g.range+160);
        if(enemy)for(let i=0;i<=g.up.wing;i++)projectile(g,wingPoint(g,i),enemy,'missile',16*g.boost,(i-1)*.46);
      }
      if(!YiQiObjectives.scan(g))g.notice('扫描标记 · 伤害 +'+(30+24*(g.up.shatter||0))+'%',1.35);
    }
    if(key==='pulse')arc(g,270+(g.up.arc||0)*65,57+(g.up.arc||0)*28);
    if(key==='shield'){
      p.barrier=2.6+.7*(g.up.wall||0);
      const ally=g.obj?.ally;
      if(ally&&ally.hp<ally.max&&distance(ally,p)<226&&p.power==='guard'){
        ally.hp=Math.min(ally.max,ally.hp+32);
        g.effect('heal',ally.x,ally.y,{text:'修复',color:'#72ffd7'});g.maneuver('supply','护盾供能 · 支援维修')
      }
    }
    if(key==='drone'){
      p.drones=10+2*(g.up.wing||0)+.5*g.tech.wing;p.wingGun=0;
      if(g.up.relay)g.scanLeft=Math.max(4,g.scanLeft);
    }
    if(key==='dash'){
      const old={x:p.x,y:p.y},length=172+35*(g.up.blink||0);
      p.x=clamp(p.x+p.dirX*length,35,1165);p.y=clamp(p.y+p.dirY*length,45,675);p.ghost=.55;
      YiQiObjectives.cross(g,old,p);
      g.effect('dash',old.x,old.y,{tx:p.x,ty:p.y,color:'#ffd69c',radius:14});
      let hit=false;
      for(const e of [...g.enemies])if(segmentDistance(e,p,old)<=e.r+25&&damage(g,e,45+30*(g.up.blink||0),'dash'))hit=true;
      if(hit&&g.up.ghost){p.energy=Math.min(p.maxEnergy,p.energy+12);arc(g,145,25,true)}
      if(hit&&linked(g,'comet')){
        g.ordnance=g.ordnance.filter(b=>segmentDistance(b,old,p)>55+b.r);
        p.cool.drone=Math.max(0,p.cool.drone-4);g.notice('彗尾追猎 · 僚机冷却 −4 秒',1.4)
      }
    }
    return true;
  }
  const wingPoint=(g,i)=>({x:g.p.x+Math.cos(g.t*2.2+2*Math.PI*i/(1+(g.up.wing||0)))*60,y:g.p.y+Math.sin(g.t*2.2+2*Math.PI*i/(1+(g.up.wing||0)))*45});
  function update(g,dt){
    const p=g.p;
    if(p.gun<=0){
      const goal=target(g,p,g.range);
      if(goal)shoot(g,goal);
    }
    if(p.drones>0&&p.wingGun<=0){
      for(let i=0;i<= (g.up.wing||0);i++){
        const from=wingPoint(g,i),to=target(g,from,g.range+130);
        if(to)projectile(g,from,to,'drone',8.2*(1+.35*(g.up.relay||0))*g.boost);
      }
      p.wingGun=.34
    }
    for(const b of g.bullets){
      b.life-=dt;
      const seek=b.kind==='missile',e=g.enemies.find(x=>x.id===b.goal&&x.hp>0&&!x.invulnerable);
      if(e||seek||b.kind==='rail'){
        // The second rail re-acquires at short range when its lead destroys the original target.
        const s=e||target(g,b,seek?615:330);
        if(s){
          const d=Math.max(.1,distance(s,b)),force=seek?9:16,velocity=seek?620:1110;
          b.vx+=((s.x-b.x)/d*velocity-b.vx)*Math.min(1,force*dt);
          b.vy+=((s.y-b.y)/d*velocity-b.vy)*Math.min(1,force*dt);b.goal=s.id
        }
      }
      const old={x:b.x,y:b.y};b.x+=b.vx*dt;b.y+=b.vy*dt;
      for(const foe of g.enemies){
        if(foe.hp<=0||foe.invulnerable||foe.escaped||segmentDistance(foe,old,b)>foe.r+6)continue;
        if(foe.boss&&foe.modules&&e?.task==='module')continue;
        b.life=0;damage(g,foe,b.dmg,b.kind==='drone'?'drone':'gun');
        if(seek){
          g.effect('ring',b.x,b.y,{radius:85,color:'#d2a4ff'});
          for(const f of g.enemies)if(foe!==f&&distance(foe,f)<=90+f.r)damage(g,f,b.dmg*.62,'splash')
        }
        break
      }
    }
    g.bullets=g.bullets.filter(b=>b.life>0);
    for(const d of g.drops){
      d.life-=dt;const len=distance(d,p);
      if(len<160+(g.up.sail||0)*80){d.x+=(p.x-d.x)*dt*6;d.y+=(p.y-d.y)*dt*6}
      if(len<35){
        d.life=0;
        if(d.kind==='repair'){p.hp=Math.min(p.maxHp,p.hp+14);p.shield=Math.min(p.maxShield,p.shield+12)}
        else p.energy=Math.min(p.maxEnergy,p.energy+23);
        g.sound('pickup');g.effect('heal',p.x,p.y,{radius:52,color:'#65f7ba',text:d.kind==='repair'?'修复':'能量'})
      }
    }
    g.drops=g.drops.filter(d=>d.life>0);
  }
  globalThis.YiQiWeapons={drive,cast,damage,hurt,update,target,wingPoint}
})();
