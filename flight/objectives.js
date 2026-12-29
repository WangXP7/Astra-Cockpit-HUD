/* ASTRA · 航段目标。只把纯数据放入 g.obj，断点恢复后通过 task 找回敌艇。 */
(() => {
  'use strict';
  const { distance, clamp, segmentDistance } = AstraCore;
  const TAU = 2 * Math.PI, AZURE = '#6af6ff', GOLD = '#ffca78', GREEN = '#70ffd2';
  const RED = '#ff7561', VIOLET = '#e6a4ff';
  const targets = {
    survey:  ['信标', 110, AZURE], capture: ['节点', 104, VIOLET],
    salvage: ['残骸', 62, GOLD], rescue: ['救生舱', 68, GREEN],
    convoy:  ['航门', 78, AZURE], mines: ['水雷', 145, RED],
    intercept: ['突防', 48, RED], siege: ['护盾锚', 57, VIOLET],
  };
  const taskKey = { mines:'ordnance', intercept:'runner', siege:'anchor' };
  const live = e => e.hp > 0 && !e.escaped;
  const matching = (g,key) => g.enemies.filter(e => e.task===key && live(e));
  const rank = (g,story,normal,ace) => g.difficulty==='story'?story:g.difficulty==='ace'?ace:normal;
  const label = (g) => targets[g.rule][0];
  const total = g => g.stage.enemies.length;
  const nearest = (points,p) => {
    let best=null,dist=Infinity;
    for (const point of points) {
      const d=distance(p,point);
      if(d<dist){best=point;dist=d;}
    }
    return best;
  };
  function marks(g) {
    const o=g.obj;
    if(g.rule==='rescue'){
      const urgent=o.points.find(a=>a.air<8);
      if(urgent)return urgent;
    }
    return nearest(o.points,g.p);
  }
  // Record contact at the instant of the dash. Only currently active markers
  // carry the flag, so a later wave cannot consume a previous dash after resume.
  function cross(g,from,to){
    const o=g.obj;
    const mark=p=>{if(segmentDistance(p,from,to)<=p.r)p.crossed=true;};
    if(o.relay)mark(o.relay);
    else if(o.exiting)mark(o.exit);
    else if(['convoy','rescue','salvage'].includes(g.rule))o.points.forEach(mark);
  }

  // Zig-zag, corkscrew and crossing paths share the same safe margins on touch and desktop.
  const routes = {
    fan:    [[.16,.6],[.42,.16],[.82,.62],[.69,.23],[.29,.76],[.5,.45]],
    line:   [[.1,.65],[.41,.22],[.87,.29],[.63,.76],[.26,.48],[.51,.02]],
    wedge:  [[.5,.41],[.25,.13],[.08,.64],[.78,.81],[.92,.24],[.56,.03]],
    pincer: [[.05,.17],[.91,.26],[.3,.71],[.72,.05],[.15,.58],[.88,.81]],
    cross:  [[.15,.12],[.86,.78],[.88,.04],[.15,.79],[.45,.15],[.64,.78]],
    spiral: [[.44,.44],[.73,.84],[.89,.24],[.47,.02],[.08,.28],[.23,.84]],
  };
  function routePoint(g,i) {
    const path=routes[g.stage.formation]||routes.fan;
    const z=(i+g.index+g.mission.sector)%path.length;
    let [a,b]=path[z];
    if((g.mission.id+g.index)%2)a=1-a;
    if(i>=path.length)b=1-b;
    let x=clamp(136+928*a+58*(g.random()-.5),119,1081);
    const y=clamp(151+458*b+38*(g.random()-.5),135,587);
    // Reserve a navigable side of a beacon even at the tidal well's closest approach.
    if(g.stage.hazard==='gravity'&&x>361&&x<839&&y>150&&y<495)x=x<600?343:857;
    return {x,y};
  }
  function createPoint(g,index) {
    const o=g.obj,r=targets[g.rule][1];
    let {x,y}=o.path[index];
    const flag=g.rule==='siege'&&matching(g,'flag')[0];
    // A mobile flagship may have flown onto the planned anchor coordinates.
    // Test a few of the alternate hardpoints before committing a position.
    if(flag&&distance(flag,{x,y})<189){
      const sockets=[{x:244,y:183},{x:956,y:183},{x:260,y:508},{x:940,y:508}];
      const gap=p=>Math.min(distance(flag,p),distance(g.p,p));
      ({x,y}=sockets.sort((a,b)=>gap(b)-gap(a))[0]);
      o.path[index]={x,y};
    }
    const point={x,y,r,id:index,originX:x,originY:y};
    if(g.rule==='rescue'){
      point.air=rank(g,40,28,20);
      point.initial=point.air;
      point.support=false;
    }
    return point;
  }
  function init(g) {
    const key=g.rule, q=g.stage.quota;
    const o=g.obj={q,done:0,opened:0,points:[],path:[],missed:0,lock:0,progress:0,
      link:0,assist:0,raids:0,groups:[],relay:null,damageWarning:false,finished:false};
    if(key==='escort'||key==='defense'){
      const cargo=key==='escort';
      const hp=Math.round((cargo?380:440)*rank(g,1.24,1,.92));
      o.ally={x:600,y:cargo?596:372,r:cargo?35:46,hp,max:hp,kind:cargo?'freighter':'station'};
      o.origin=g.random()>.5?1:-1;
      return;
    }
    if(!targets[key])return;
    for(let i=0;i<q;i++){
      const point=routePoint(g,i),prev=o.path[i-1];
      // Mirrored late gates and gravity-safe lanes can otherwise coincide.
      // Keep adjacent pickups distinct even when two pods drift towards each other.
      if(prev&&distance(prev,point)<(key==='rescue'?232:208)){
        point.x=prev.x<600?951:249;
      }
      o.path.push(point);
    }
    for(let i=0;i<q;){
      const n=q-i;
      const pair=key==='mines'||key==='salvage'?n!==3:
        key==='rescue'?q>=5&&n>2:key==='intercept'&&i>0&&(n===2||q>=7&&n>=4);
      i+=pair&&n>1?2:1;
      o.groups.push(i);
    }
    if(key==='intercept'){
      o.limit=Math.min(q,rank(g,3,2,1));
      for(let i=0;i<q;i++) {
        const lane=(g.mission.id+i*3+g.index)%7;
        const flank=i>0&&(i===q-1||i%3===0||g.stage.elite&&i%2===1);
        o.path[i]=flank?{x:lane<3?83:1117,y:rank(g,207,321,377)}:
          {x:140+lane*152+44*(g.random()-.5),y:54};
        if(flank&&i>0&&distance(o.path[i],o.path[i-1])<330)o.path[i].x=1200-o.path[i].x;
      }
    }
    if(key==='siege'){
      const hp=Math.round((355+g.mission.sector*17+g.index*31)*rank(g,.82,1,1.16));
      g.spawn('carrier',600,95,{task:'flag',hp,max:hp,invulnerable:true,r:41,size:116});
    }
    if(key==='capture')o.link=rank(g,4.4,5.8,6.4);
    if(key==='salvage')o.exit={x:o.path[q-1].x>600?220:980,y:562,r:87};
    openWave(g);
  }
  // Count only the regular wave. Optional raiders and launched fighters do not
  // inflate the counter or keep a new objective locked after the last escort falls.
  function pressure(g) {
    const mobile=g.enemies.reduce((n,e)=>n+(!e.task&&!e.spawned&&live(e)?1:0),0);
    return Math.max(0,g.sent-mobile);
  }
  function raid(g,focus) {
    const o=g.obj;
    if(g.cleared||g.enemies.length>=13||o.raids>=3+(g.stage.elite?1:0))return;
    const cargo=!!o.ally;
    const n=o.raids++;
    const port=(n+g.index)%2?1:-1;
    const late=g.mission.sector>=4, heavy=g.mission.sector>=8||g.stage.elite;
    const pack=cargo?['lancer',late?'weaver':'gunner',heavy?'warden':'scout','scout']:
      [n%2?'gunner':'lancer',late?'splitter':'scout',heavy?'weaver':'scout'];
    const count=Math.min(pack.length,rank(g,2,late||cargo?3:2,4));
    for(let i=0;i<count;i++){
      const side=i%2?-port:port;
      let x=600+side*(510-(i>1?123:0)),y=clamp(focus.y-86+i*49,76,622);
      if(distance({x,y},g.p)<235||distance({x,y},focus)<211){
        x=clamp(focus.x-side*256,96,1104);
        y=g.p.y>341?80:624;
        if(distance({x,y},focus)<195)x=focus.x>600?133:1067;
      }
      g.spawn(pack[i],x,y,{spawned:true,side,gun:1.48+i*.34});
      g.effect('warning',x,y,{color:RED,radius:51});
    }
    if(cargo)g.notice('两翼来袭 · 靠近友舰开屏障',1.45);
  }
  function unlockAt(g) {
    const o=g.obj;
    if(!o.opened || g.cleared)return 0;
    const fraction=g.rule==='siege'?.75:.95;
    const wave=o.groups.indexOf(o.opened)+1;
    return Math.ceil(total(g)*fraction*wave/Math.max(1,o.groups.length-1));
  }
  function release(g) {
    const o=g.obj;
    if(o.opened>=o.q)return;
    const start=!o.lock;
    o.lock=Math.max(0,unlockAt(g)-pressure(g)-o.assist);
    if(!o.lock){openWave(g);return;}
    // One optional shortcut per long crossing. The same wave can always be
    // opened by destroying its escort, so the player is never forced to detour.
    if(start&&o.lock>=7){
      const to=o.path[o.opened], side=to.x>600?1:-1;
      const x=g.p.x>600?242:958;
      const y=to.y>351?207:502;
      o.relay={x:Math.abs(x-to.x)<174?600-side*105:x,y,r:65,skip:Math.min(5,Math.floor(o.lock/3))};
      if(g.stage.hazard==='gravity')o.relay.x=x;
      if(distance(g.p,o.relay)<236)o.relay.x=g.p.x>600?180:1020;
      raid(g,o.relay);
    }
    if(o.relay&&(o.relay.crossed||distance(g.p,o.relay)<=o.relay.r)){
      const r=o.relay;
      o.assist=Math.min(o.lock,r.skip);
      o.relay=null;
      g.effect('ring',r.x,r.y,{color:GOLD,radius:88});g.sound('pickup',r.x);
      g.notice('中继接通 · 绕过 '+o.assist+' 架拦截机',1.35);
      o.lock-=o.assist;
      if(!o.lock)openWave(g);
    }
  }
  function openWave(g) {
    const o=g.obj,key=g.rule;
    const count=o.groups.find(n=>n>o.opened)-o.opened;
    o.lock=o.assist=0;o.relay=null;
    for(let i=0;i<count;i++){
      const point=createPoint(g,o.opened++);
      const {x,y}=point;
      const hidden=g.scanLeft<=0&&g.mission.sector>=2&&(o.opened+g.index)%2===0;
      if(key==='mines'){
        g.spawn('mine',x,y,{task:'ordnance',fixed:true,r:23,size:61,invulnerable:hidden});
      }else if(key==='intercept'){
        g.spawn('scout',x,y,{task:'runner',size:58,r:22,invulnerable:hidden});
      }else if(key==='siege'){
        g.spawn('warden',x,y,{task:'anchor',fixed:true,r:31,size:83});
      }else o.points.push(point);
      g.effect(key==='intercept'?'warning':'ring',x,y,{color:targets[key][2],radius:46});
    }
    if(o.opened>count)g.sound('lock');
  }
  function claim(g,point) {
    const o=g.obj;
    if(!o.points.includes(point))return;
    o.points.splice(o.points.indexOf(point),1);
    o.done++;
    g.sound('pickup',point.x);
    g.effect('ring',point.x,point.y,{color:targets[g.rule][2],radius:94});
    if(o.done===o.q&&g.rule==='salvage'){
      o.exiting=true;
      g.notice('残骸入舱 · 驶入撤离环');
      g.effect('ring',o.exit.x,o.exit.y,{radius:100,color:GREEN});
    }else if(o.done<o.q)g.notice(label(g)+' · '+o.done+'/'+o.q,1.05);
    if(g.rule==='convoy'&&(g.p.power==='cruise'||g.p.ghost>0&&g.p.cool.dash>0)){
      g.p.cool.dash=0;g.p.energy=Math.min(g.p.maxEnergy,g.p.energy+12);
      g.maneuver('slip','借道加速 · 相移已就绪')
    }
    if(g.rule==='salvage'&&g.scanLeft>0){
      g.p.shield=Math.min(g.p.maxShield,g.p.shield+11);
      g.maneuver('recycle','拆解补盾')
    }
    if(!o.points.length&&o.done<o.q)release(g);
  }
  function scan(g){
    const o=g.obj;
    if((g.rule==='mines'||g.rule==='intercept')&&reveal(g,true)){
      g.notice('信号已解码 · 集火标记目标',1.35);return true;
    }
    if(g.rule==='survey'&&o.points.length){
      const p=o.points[0];
      if(distance(p,g.p)<=p.r){
        claim(g,p);return true;
      }
      g.notice('已标记敌机 · 进入信标圈后再扫描',1.55);
      return true;
    }
    if(g.rule==='rescue'&&o.points.some(p=>!p.support)){
      for(const p of o.points)if(!p.support){p.air+=6;p.support=true;}
      g.notice('救生舱已接收供氧指令 · 余量 +6 秒',1.45);
      return true;
    }
    return false;
  }
  function reveal(g,scanned){
    let found=false;
    for(const e of g.enemies){
      if(!live(e)||!e.invulnerable||!['runner','ordnance'].includes(e.task))continue;
      if(scanned||distance(g.p,e)<=307){
        e.invulnerable=false;found=true;
        g.effect('ring',e.x,e.y,{color:AZURE,radius:68});
      }
    }
    return found;
  }
  function allyTick(g,dt) {
    const o=g.obj, a=o.ally;
    if(a.hp<=0)return false;
    const escort=g.rule==='escort';
    if(!o.damageWarning&&a.hp<a.max*.35){
      o.damageWarning=true;
      g.sound('warn',a.x);g.notice((escort?'货轮':'空间站')+'受创 · 靠近开启屏障');
    }
    const fraction=pressure(g)/total(g);
    if(fraction>=[.19,.43,.68,.86][o.raids])raid(g,a);
    if(!escort)return g.cleared;
    const near=distance(g.p,a)<226;
    const cover=g.p.barrier>0&&near;
    const escortTime=87+o.q*2;
    o.progress=g.cleared?1:Math.min(1,o.progress+dt*(near?1.05:.57)/escortTime+
      dt*(cover?.35:0)/escortTime+Math.max(0,fraction-o.done)*.67);
    o.done=fraction;
    a.x=600+o.origin*(130+g.index*27)*Math.sin(TAU*o.progress);
    a.y=596-o.progress*477;
    return o.progress>=1;
  }
  function enemyTick(g) {
    const o=g.obj,key=g.rule;
    const active=matching(g,taskKey[key]);
    if(key!=='siege')reveal(g,g.scanLeft>0);
    if(key==='intercept'){
      for(const e of active)if(e.y>680){
        e.escaped=true;
        o.missed++;
        g.sound('warn',e.x);g.notice('突防艇越线 · '+o.missed+'/'+o.limit,1.45);
      }
      if(o.missed>=o.limit){g.fail('突防艇突破防线');return false;}
    }
    const living=active.reduce((n,e)=>n+Number(live(e)),0);
    o.done=o.opened-living;
    if(o.done<o.q){
      if(!living)release(g);
      return false;
    }
    if(key==='siege'){
      const ship=matching(g,'flag')[0];
      if(!ship)return true;
      if(ship.invulnerable){
        ship.invulnerable=false;
        g.sound('lock');g.notice('护盾瓦解 · 攻击旗舰');
        g.effect('ring',ship.x,ship.y,{color:GOLD,radius:118});
      }
      o.progress=1-ship.hp/ship.max;
      return false;
    }
    if(key==='mines'&&g.threats?.some(a=>a.type==='blast'&&a.label==='地雷'&&a.time>0))return false;
    return true;
  }
  function pointTick(g,dt) {
    const o=g.obj;
    if(o.exiting)return !!o.exit.crossed||distance(g.p,o.exit)<=o.exit.r;
    if(o.done>=o.q)return true;
    if(!o.points.length){release(g);return false;}
    if(g.rule==='survey'){
      if(g.cleared&&distance(g.p,o.points[0])<=o.points[0].r)g.p.cool.scan=0;
      return false;
    }
    if(g.rule==='capture'){
      const p=o.points[0];
      if(distance(g.p,p)<=p.r){
        const linkBoost=g.p.barrier>0?1.65:1;
        o.progress=Math.min(1,o.progress+dt*(g.cleared?2.2:linkBoost)/o.link);
        if(!g.cleared&&g.p.barrier>0&&!p.energized){
          p.energized=true;g.maneuver('uplink','屏障中继 · 接管提速')
        }
      }
      if(o.progress>=1){claim(g,p);o.progress=0;}
    }else{
      for(let i=o.points.length-1;i>=0;i--){
        const p=o.points[i];
        if(p.crossed){claim(g,p);continue;}
        if(g.rule==='rescue'){
          p.x=p.originX+Math.sin(g.t*.64+p.id*2)*42;
          p.y=p.originY+Math.cos(g.t*.39+p.id)*29;
          p.air-=dt;
          if(p.air<8&&!p.alert){
            p.alert=true;
            g.sound('warn',p.x);g.notice('救生舱缺氧 · 立刻接近');
          }
          if(p.air<=0){g.fail('救生舱氧气耗尽');return false;}
        }
        if(distance(p,g.p)<=p.r)claim(g,p);
      }
    }
    return o.done===o.q&&!o.exiting;
  }
  function tick(g,dt){
    const o=g.obj;
    if(o.finished)return true;
    if(o.ally)o.finished=allyTick(g,dt);
    else if(taskKey[g.rule])o.finished=enemyTick(g);
    else if(targets[g.rule])o.finished=pointTick(g,dt);
    else o.finished=g.cleared;
    return o.finished;
  }
  function target(g){
    const o=g.obj;
    if(o.finished)return null;
    if(o.ally)return {x:o.ally.x,y:o.ally.y+Math.min(66,667-o.ally.y),r:90,label:g.rule==='escort'?'货轮':'空间站'};
    if(o.exiting)return {...o.exit,label:'撤离'};
    if(o.relay)return {x:o.relay.x,y:o.relay.y,r:o.relay.r,label:'中继'};
    if(taskKey[g.rule]){
      const task=g.rule==='siege'&&o.done===o.q?'flag':taskKey[g.rule];
      const active=matching(g,task);
      const e=task==='runner'?active.sort((a,b)=>b.y-a.y||distance(g.p,a)-distance(g.p,b))[0]:nearest(active,g.p);
      if(!e)return null;
      const aim={x:e.x,y:e.y,r:63,label:task==='flag'?'旗舰':label(g)};
      if(task==='runner')aim.y=clamp(e.y+205,248,629);
      else{
        const a=Math.atan2(365-e.y,600-e.x);
        aim.x=clamp(e.x+Math.cos(a)*235,98,1100);
        aim.y=clamp(e.y+Math.sin(a)*235,90,640);
      }
      return aim;
    }
    const p=marks(g);
    return p?{x:p.x,y:p.y,r:p.r,label:label(g)}:null;
  }
  function hint(g){
    const o=g.obj,key=g.rule;
    const progress=(title,detail,ratio)=>({title,detail,ratio:clamp(ratio,0,1)});
    if(o.finished)return progress('航段完成','航道已净空',1);
    const t=total(g), count=o.done+'/'+o.q, killed=pressure(g);
    if(key==='boss'&&g.boss){
      const b=g.boss;
      const tip=b.modules?'击破'+AstraFoes.modules[b.kind][0]+' × '+b.modules:'首领装甲 '+Math.ceil(100*b.hp/b.max)+'%';
      return progress(g.mission.bossName+' · '+b.phase+'/3',tip,.5+.5*(1-b.hp/b.max));
    }
    if(o.ally){
      const a=o.ally, hp=Math.ceil(a.hp/a.max*100);
      const note=distance(g.p,a)>=226?'靠近支援':g.p.barrier>0?'屏障生效':'可开屏障';
      return key==='escort'?progress('护航 '+Math.floor(o.progress*100)+'%','货轮 '+hp+'% · '+note,o.progress):
        progress('守站 '+hp+'%','歼敌 '+killed+'/'+t+' · '+note,killed/t);
    }
    if(key==='hunt'||key==='boss'){
      const escort=key==='boss';
      const extra=g.enemies.filter(e=>e.spawned&&live(e)).length;
      const status=extra&&killed===t?'残余增援 '+extra:g.stage.elite?'警戒精英':'清除敌群';
      return progress((escort?'前锋 ':'歼灭 ')+killed+'/'+t,status,killed/t*(escort?.5:1));
    }
    if(o.exiting)return progress('返回撤离环','已打捞 '+count,.94);
    if(key==='siege'&&o.done===o.q)return progress('击毁旗舰','护盾瓦解 · 装甲 '+Math.ceil(100*(1-o.progress))+'%',.69+.31*o.progress);
    const title=label(g)+' '+count;
    const ratio=o.done/o.q*(key==='siege'?.69:key==='salvage'?.94:1);
    if(o.lock)return progress(title,o.relay?'击退 '+o.lock+' 架 · 过环加速':'击退拦截编队 · 余 '+o.lock,ratio);
    if((key==='mines'||key==='intercept')&&matching(g,taskKey[key]).some(e=>e.invulnerable)){
      return progress(title,'隐蔽 · 接近或扫描',ratio);
    }
    if(key==='survey'){
      const p=o.points[0],left=g.p.cool.scan;
      const msg=left>0?'扫描冷却 '+left.toFixed(1)+' 秒':p&&distance(g.p,p)<=p.r?'圈内 · 立即扫描':'入圈后使用扫描';
      return progress(title,msg,ratio);
    }
    if(key==='capture')return progress(title,'驻留圈内 '+Math.floor(o.progress*100)+'%',(o.done+o.progress)/o.q);
    if(key==='intercept')return progress('截击 '+(o.done-o.missed)+'/'+o.q,'漏网 '+o.missed+'/'+o.limit+' 即失败',ratio);
    if(key==='rescue'){
      const air=Math.ceil(Math.min(...o.points.map(p=>p.air)));
      return progress(title,o.points.length?'供氧 '+air+' 秒 · 靠近回收':'人员已接回',ratio);
    }
    return progress(title,key==='convoy'?'穿越亮起的航门':key==='mines'?'远离爆炸圈':key==='siege'?'护盾未破 · 集火锚点':'靠近回收',ratio);
  }

  // Label anchors stay in world units. A portrait camera turns clockwise, so its labels
  // are laid out in the rotated screen rectangle and then counter-rotated into the HUD.
  function draw(ctx,g,small=false,portrait=false,screenScale=1) {
    const o=g.obj,key=g.rule;
    if(!o||o.finished||(!o.ally&&!targets[key]))return;
    const active=targets[key], t=g.t, scale=small?1.25:1;
    const width=portrait?720:1200, height=portrait?1200:720;
    const boxes=[];
    const avoid=[g.p,o.ally,...g.enemies.filter(e=>e.task&&live(e)),...o.points].filter(Boolean);
    ctx.save();
    const tag=(x,y,text,color,offset=53)=>{
      ctx.save();
      const font=small?clamp(Math.ceil(12/screenScale),24,42):18;
      ctx.font='600 '+font+'px "Segoe UI", "Microsoft YaHei", sans-serif';
      const w=Math.ceil(ctx.measureText(text).width)+22,h=font+11;
      const tx=clamp(portrait?720-y:x,w/2+8,width-w/2-8),sy=portrait?x:y;
      const free=cy=>cy>=h/2+8&&cy<=height-h/2-8&&
        !boxes.some(b=>Math.abs(tx-b.x)<(w+b.w)*.5+5&&Math.abs(cy-b.y)<h+5)&&
        !avoid.some(p=>{
          const r=p===g.p?39:p.task==='flag'?74:p.r+6;
          return Math.abs(tx-(portrait?720-p.y:p.x))<w/2+r&&Math.abs(cy-(portrait?p.x:p.y))<h/2+r;
        });
      const ty=[sy-offset,sy+offset,sy-offset-h,sy+offset+h].find(free)??
        clamp(sy>offset+h/2+18?sy-offset:sy+offset,h/2+8,height-h/2-8);
      boxes.push({x:tx,y:ty,w});
      ctx.translate(portrait?ty:tx,portrait?720-tx:ty);
      if(portrait)ctx.rotate(-Math.PI/2);
      ctx.fillStyle='#04131ede';ctx.fillRect(-w/2,-h/2,w,h);
      ctx.fillStyle=color;ctx.fillRect(-w/2,-h/2,2.5,h);
      ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(text,1,1);
      ctx.restore();
    };
    function arc(p,r,color,w=2.4,alpha=1,start=0,len=TAU) {
      ctx.save();ctx.globalAlpha*=alpha;ctx.strokeStyle=color;ctx.lineWidth=w*scale;
      ctx.beginPath();ctx.arc(p.x,p.y,r,start,start+len);ctx.stroke();ctx.restore();
    }
    function line(a,b,color,alpha=.6,w=2,dash=[]) {
      ctx.save();ctx.globalAlpha*=alpha;ctx.strokeStyle=color;ctx.lineWidth=w*scale;
      ctx.setLineDash(dash);ctx.lineDashOffset=-t*19;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.restore();
    }
    function beacon(p,color,intensity) {
      const {x,y,r}=p;
      const glow=ctx.createRadialGradient(x,y,r*.52,x,y,r);
      glow.addColorStop(0,color+'06');glow.addColorStop(1,color+(intensity?'36':'1f'));
      ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
      arc(p,r,color,1.45,.62);
      for(let j=0;j<4;j++)arc(p,r+3,color,3,.9,t*.42+j*Math.PI*.5,.33);
      if(intensity)arc(p,r-6,color,2,.6+.35*Math.sin(t*3.6));
    }
    function hull(kind,p,size,rotation=0) {
      if(globalThis.AstraHulls)AstraHulls.draw(ctx,kind,p.x,p.y,size,rotation,t,{});
    }
    function arrow(a,b,r,color){
      const angle=Math.atan2(b.y-a.y,b.x-a.x);
      if(distance(a,b)<r+38)return;
      const x=b.x-(r+17)*Math.cos(angle),y=b.y-(r+17)*Math.sin(angle);
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle=color;
      ctx.beginPath();ctx.moveTo(9,0);ctx.lineTo(-7,8);ctx.lineTo(-3,0);ctx.lineTo(-7,-8);ctx.closePath();ctx.fill();ctx.restore();
    }
    if(o.relay){
      const m=o.relay;
      beacon(m,GOLD,false);
      arrow(g.p,m,m.r,GOLD);
      line(g.p,m,GOLD,.32,1.5,[10,12]);
      arc(m,m.r-15,GOLD,2,.81,t*1.3,3.8);
      tag(m.x,m.y,'中继 · 省 '+Math.min(o.lock,m.skip)+' 架',GOLD,m.r+24);
    }
    if(o.ally){
      const a=o.ally, close=distance(g.p,a)<226, shield=close&&g.p.barrier>0;
      const color=a.hp/a.max<.35?RED:GREEN;
      if(key==='escort'){
        let prev=a;
        for(let i=1;i<=18;i++){
          const n=o.progress+i*(1-o.progress)/18;
          const next={x:600+o.origin*(130+g.index*27)*Math.sin(TAU*n),y:596-n*477};
          line(prev,next,AZURE,.29,2,[7,6]);prev=next;
        }
        arc(prev,28,AZURE,1.8,.5);
      }
      if(shield)arc(a,a.r+27,AZURE,3,.85);
      if(close)line(g.p,a,shield?AZURE:GREEN,shield?.8:.3,1.4,[10,8]);
      arc(a,a.r+16,'#10293d',6,.9);
      arc(a,a.r+16,color,4,.9,-Math.PI*.5,TAU*a.hp/a.max);
      tag(a.x,a.y,(key==='escort'?'货轮 ':'空间站 ')+Math.ceil(100*a.hp/a.max)+'%',color,a.r+40);
    }else if(taskKey[key]){
      if(key==='intercept'){
        line({x:22,y:680},{x:1178,y:680},RED,.65,2,[12,9]);
      }
      const flag=key==='siege'&&matching(g,'flag')[0];
      for(const e of matching(g,taskKey[key])){
        if(key==='mines'){
          arc(e,145,RED,1.4,.34);arc(e,39,RED,2.5,.75,t*1.4,4.9);
          tag(e.x,e.y,e.invulnerable?'隐雷 · 扫描':'水雷',GOLD,57);
        }else if(key==='siege'){
          if(flag)line(e,flag,VIOLET,.7,2,[11,6]);
          arc(e,e.r+16,VIOLET,3,.95,-Math.PI*.5,e.hp/e.max*TAU);
          tag(e.x,e.y,'护盾锚',VIOLET,68);
        }else{
          const color=e.y>490?RED:GOLD;
          line(e,{x:e.x,y:680},color,.43,2.4,[13,9]);
          arrow(e,{x:e.x,y:680},12,color);
          tag(e.x,e.y,e.invulnerable?'隐艇 · 扫描':'突防艇',color,54);
        }
      }
      if(flag){
        const color=flag.invulnerable?VIOLET:RED;
        arc(flag,flag.r+26,color,3,.8,-TAU/4,TAU*flag.hp/flag.max);
        if(flag.invulnerable)for(let j=0;j<3;j++)arc(flag,flag.r+32,color,2,.7,j*TAU/3-t*.48,1.04);
        tag(flag.x,flag.y,flag.invulnerable?'旗舰 · 有盾':'旗舰 · 集火',color,flag.r+58);
      }
    }else{
      const point=o.exiting?o.exit:marks(g);
      const move=point&&(key==='convoy'||key==='survey');
      if(move&&o.opened<o.q){
        const next=o.path[o.opened];
        line(point,next,AZURE,.22,1.7,[8,8]);
        arc(next,27,AZURE,1.8,.36);
      }
      if(point&&distance(g.p,point)>point.r){
        const color=o.exiting?GREEN:active[2];
        line(g.p,point,color,.37,1.7,[7,11]);arrow(g.p,point,point.r,color);
      }
      for(const p of o.exiting?[o.exit]:o.points){
        const {x,y,r}=p,inside=distance(g.p,p)<=r;
        const color=o.exiting?GREEN:key==='rescue'&&p.air<8?RED:active[2];
        beacon(p,color,inside);
        let text='';
        if(o.exiting){text='撤离';}
        else if(key==='survey'){
          hull('beacon',p,55,t*.32);
          text=inside?(small?'点扫描':'扫描 R'):'信标 '+(p.id+1);
        }else if(key==='capture'){
          hull('beacon',p,61,-t*.24);
          arc(p,r-7,VIOLET,6,1,-TAU/4,o.progress*TAU);
          text=inside?'接管 '+Math.floor(o.progress*100)+'%':'进入节点';
        }else if(key==='rescue'){
          hull('pod',p,53,.23*Math.sin(t+p.id));
          arc(p,r-6,color,3,.95,-TAU/4,Math.min(1,p.air/p.initial)*TAU);
          text='舱 '+Math.ceil(p.air)+'s';
        }else if(key==='salvage'){
          hull('scrap',p,53,t*.44+p.id);text='残骸';
        }else if(key==='convoy')text='航门 '+(p.id+1);
        if(key==='convoy'||o.exiting){
          for(let j=0;j<3;j++)arc(p,r-13-7*j,color,2,.75-j*.18,t*.68+j*.25,4.25);
        }
        tag(x,y,text,color,r+23);
      }
    }
    ctx.restore();
  }
  globalThis.AstraObjectives={init,tick,scan,cross,target,hint,draw};
})();
