(() => {
  'use strict';
  const {clamp,distance}=AstraCore;
  const names={
    none:['稳定轨道','当前空域没有额外危险。'],
    rocks:['碎石带','横穿的小行星会撞伤双方，提前调整航线。'],
    fog:['离子雾','射程缩短至 470，开启扫描可穿透浓雾。'],
    gravity:['潮汐井','持续向涡心引力区牵引，贴近核心会受损。'],
    flare:['耀斑','向光带窄边移动，或用屏障挡住冲击。'],
    storm:['电磁风暴','紫色闪电圈预告落雷，避免在原地停留。'],
    ice:['低温滑流','转向惯性增大，松手后仍有滑行。']
  };
  function update(g,dt) {
    const h=g.stage.hazard;
    if(h==='gravity'){
      const v=g.hazards[0]||{type:'well',r:43};
      v.x=600+194*Math.cos(g.time*.31);v.y=322+119*Math.sin(g.time*.37);g.hazards[0]=v;
      const d=distance(v,g.p)||1;
      const f=dt*clamp(165-.27*d,0,145);
      g.p.x=clamp(g.p.x+f*(v.x-g.p.x)/d,35,1165);g.p.y=clamp(g.p.y+f*(v.y-g.p.y)/d,45,675);
      // Persistent contact is one hit per damage interval, including shield blocks.
      if(d<44&&g.time>=(v.nextHit||0)){
        v.nextHit=g.time+.36;
        g.hurt(9,'引力井')
      }
    }
    g.zoneClock-=dt;
    if(g.zoneClock<=0){
      g.zoneClock=5.3;
      if(h==='storm'){
        for(let k=0;k<3;k++){
          const x=k?110+g.random()*970:g.p.x,y=k?98+g.random()*520:g.p.y;
          AstraFoes.warn(g,{x,y},'blast',x,y,73,1.58+k*.2,18,{label:'离子风暴',color:'#f187ff'})
        }
      }
      if(h==='flare'){
        const y=clamp(g.p.y+g.random()*120-60,60,670);
        AstraFoes.warn(g,{x:0,y},'beam',1200,y,40,1.7,25,{label:'恒星耀斑',color:'#ffc477'});
      }
      if(h==='rocks'){
        g.zoneClock=3.2;
        const dir=g.random()<.5?1:-1;
        g.hazards.push({type:'rock',x:dir>0?-55:1255,y:70+g.random()*510,vx:dir*(95+g.random()*75),vy:g.random()*32-16,r:26+g.random()*19,spin:g.random()*5,life:15});
      }
    }
    if(h==='rocks'){
      for(const a of g.hazards){
        a.x+=dt*a.vx;a.y+=dt*a.vy;a.life-=dt;
        if(distance(a,g.p)<a.r+g.p.r){g.hurt(19,'碎石');a.life=0}
        for(const e of g.enemies)if(!e.invulnerable&&!e.fixed&&distance(a,e)<a.r+e.r){g.damage(e,32,'rock');a.life=0;break}
        if(a.life<=0)g.effect('boom',a.x,a.y,{radius:a.r,color:'#cbac86'})
      }
      g.hazards=g.hazards.filter(a=>a.life>0&&a.x>-90&&a.x<1290)
    }
  }
  globalThis.AstraWeather={names,update};
})();
