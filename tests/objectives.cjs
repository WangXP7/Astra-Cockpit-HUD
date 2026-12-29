'use strict';
// Run with node tests/objectives.cjs. Fixtures use the actual flight, input,
// shooting, waves and snapshot code. No web server or test-only game hooks.
const assert = require('node:assert/strict');
for (const script of ['campaign','core','foes','weapons','weather','objectives']) {
  require('../flight/'+script+'.js');
}
const { Flight, distance }=AstraCore;
const { missions, rules }=AstraCampaign;
const Obj=AstraObjectives;
const dt=1/60;
function make(rule,index=0,difficulty='normal',minimumSector=0){
  const m=missions.find(m=>m.rule===rule&&m.sector>=minimumSector);
  const g=new Flight({id:m.id,difficulty,assist:true});
  if(index){g.index=index;g.initStage();}
  return g;
}
function move(g,p){assert.ok(p);g.p.x=p.x;g.p.y=p.y;}
function inspect(g){
  const {title,detail,ratio}=g.hint;
  assert.ok(title&&detail&&ratio>=0&&ratio<=1);
  assert.doesNotMatch(title+detail,/NaN|Infinity|undefined/);
  const p=g.objective;
  if(p)assert.ok(p.x>=35&&p.x<=1165&&p.y>=45&&p.y<=675&&p.r>0&&p.label);
}
function restore(g){
  const snapshot=g.state(), h=Flight.restore(snapshot,()=>{});
  assert.ok(h);
  assert.deepEqual(g.obj,h.obj);
  assert.deepEqual(g.hint,h.hint);
  assert.deepEqual(g.objective,h.objective);
  return h;
}
function checkSurvey(){
  const g=make('survey');
  move(g,{x:35,y:45});
  assert.ok(g.cast('scan'));
  assert.equal(g.obj.done,0,'scanning from afar cannot calibrate a beacon');
  move(g,g.objective);
  assert.equal(g.cast('scan'),false,'ordinary scan cooldown still applies');
  g.p.cool.scan=0;
  assert.ok(g.cast('scan'));
  assert.equal(g.obj.done,1);
  assert.ok(g.obj.relay&&g.obj.lock);
  const before=g.obj.lock,shortcut=restore(g);
  move(shortcut,shortcut.objective);Obj.tick(shortcut,dt);
  assert.ok(shortcut.obj.lock<before);
  assert.equal(shortcut.obj.relay,null);
  const reduced=shortcut.obj.lock;
  Obj.tick(shortcut,dt);
  assert.equal(shortcut.obj.lock,reduced,'relay can only advance this group once');
  for(const saved of [g,shortcut]){
    saved.enemies=[];saved.sent=saved.stage.enemies.length;saved.cleared=true;
    Obj.tick(saved,dt);
    assert.equal(saved.obj.points.length,1);
    move(saved,saved.objective);
    Obj.tick(saved,dt);
    assert.equal(saved.p.cool.scan,0,'no waiting for the scan after a clean sweep');
    assert.ok(saved.cast('scan'));
    assert.equal(Obj.tick(saved,dt),true);
  }
}
function checkRescue(){
  const g=make('rescue');
  move(g,{x:35,y:45});
  const p=g.obj.points[0],air=p.air;
  assert.ok(g.cast('scan'));
  assert.equal(p.air,air+6);
  Obj.scan(g);assert.equal(p.air,air+6,'one oxygen reserve per capsule');
  p.air=7.01;
  assert.equal(Obj.tick(g,.02),false);
  assert.ok(p.alert);
  const h=restore(g);
  move(h,h.objective);Obj.tick(h,dt);
  assert.equal(h.obj.done,1);
  p.air=.01;Obj.tick(g,dt);
  assert.equal(g.flight,'defeat');
  assert.match(g.reason,/氧气/);
}
function checkPositions(){
  const g=make('capture');
  assert.ok(g.obj.q>=2);
  move(g,g.objective);Obj.tick(g,2);
  const saved=g.obj.progress;
  assert.ok(saved>0&&saved<1);
  move(g,{x:35,y:45});Obj.tick(g,4);
  assert.equal(g.obj.progress,saved,'evading fire preserves captured bandwidth');
  const h=restore(g);
  move(h,h.objective);Obj.tick(h,h.obj.link);
  assert.equal(h.obj.done,1);
  assert.equal(h.obj.progress,0);
  const c=make('convoy');
  move(c,c.obj.path[1]);Obj.tick(c,dt);
  assert.equal(c.obj.done,0,'future gate cannot be crossed early');
  move(c,c.objective);Obj.tick(c,dt);
  assert.equal(c.obj.done,1);
  const s=make('salvage');
  s.cleared=true;s.sent=s.stage.enemies.length;
  move(s,s.obj.exit);assert.equal(Obj.tick(s,dt),false);
  for(let step=0;!s.obj.exiting&&step<10;step++){
    move(s,s.objective);assert.equal(Obj.tick(s,dt),false);
  }
  assert.ok(s.obj.exiting);
  assert.equal(s.obj.done,s.obj.q);
  const exiting=restore(s);
  move(exiting,exiting.objective);
  assert.equal(Obj.tick(exiting,dt),true);
}
function checkEnemies(){
  const i=make('intercept');i.sent=i.stage.enemies.length;
  for(let n=0;n<i.obj.limit;n++){
    const runner=i.enemies.find(e=>e.task==='runner'&&!e.escaped);
    runner.y=680;Obj.tick(i,dt);
    assert.equal(i.obj.missed,n);
    runner.y=681;Obj.tick(i,dt);
    assert.ok(runner.escaped);
    assert.equal(i.obj.missed,n+1);
    if(n+1<i.obj.limit){
      Obj.tick(i,dt);assert.equal(i.obj.missed,n+1);
    }
  }
  assert.equal(i.flight,'defeat');assert.match(i.reason,/防线/);
  for(const rule of ['mines','intercept']){
    const g=make(rule,1,'normal',2);
    const e=g.enemies.find(e=>e.invulnerable);
    assert.ok(e);
    assert.equal(g.damage(e,1000),false);
    const h=restore(g);
    move(h,{x:e.x,y:e.y+70});Obj.tick(h,dt);
    assert.ok(h.enemies.some(f=>f.id===e.id&&!f.invulnerable),'short-range detection works without a scan');
    g.cast('scan');assert.equal(e.invulnerable,false);
    assert.ok(g.damage(e,1000));
    if(rule==='mines')assert.ok(g.threats.some(a=>a.type==='blast'&&a.time>0));
  }
  const g=make('siege');
  const flag=g.enemies.find(e=>e.task==='flag');
  assert.equal(g.damage(flag,1e4),false);
  g.sent=g.stage.enemies.length;
  for(let n=0;n<g.obj.q;n++){
    const anchor=g.enemies.find(e=>e.task==='anchor'&&e.hp>0);
    assert.ok(anchor?.fixed);
    assert.ok(g.damage(anchor,1e4));
    assert.equal(Obj.tick(g,dt),false);
    assert.equal(flag.invulnerable,n<g.obj.q-1);
  }
  g.damage(flag,flag.max/2);Obj.tick(g,dt);
  assert.equal(g.obj.progress,.5);
  g.damage(flag,1e4);assert.ok(Obj.tick(g,dt));
}
function checkAllies(){
  for(const rule of ['escort','defense']){
    const g=make(rule);
    const a=g.obj.ally;
    move(g,{x:a.x+225,y:a.y});
    assert.ok(g.cast('shield'));g.hurt(100,'test',true);
    assert.equal(a.hp,a.max);
    move(g,{x:a.x+227,y:a.y});g.hurt(100,'test',true);
    assert.ok(a.hp<a.max);
    const fresh=restore(g);
    fresh.sent=Math.ceil(.25*fresh.stage.enemies.length);
    Obj.tick(fresh,dt);
    assert.equal(fresh.obj.raids,1);
    assert.ok(fresh.enemies.some(e=>e.spawned));
    g.hurt(1e4,'test',true);g.tick(dt);
    assert.equal(g.flight,'defeat');
    assert.equal(g.obj.finished,false);
  }
  const near=make('escort'),far=restore(near);
  move(far,{x:35,y:45});
  Obj.tick(near,1);Obj.tick(far,1);
  assert.ok(near.obj.progress>far.obj.progress);
  far.sent=4;far.kills=4;
  Obj.tick(far,dt);
  assert.ok(far.obj.progress>near.obj.progress);
}
// Resolve the public objective interface with fixture kills and exact positions.
// This verifies reachability of each route, not player performance or game length.
function solveAll(){
  let count=0;
  const seen=new Set();
  for(const m of missions){
    for(const [index,stage] of m.stages.entries()){
      const g=new Flight({id:m.id});
      if(index){g.index=index;g.initStage();}
      seen.add(g.rule);count++;
      if(m.rule==='boss')assert.equal(g.rule,g.last?'boss':'hunt');
      inspect(g);restore(g);
      for(const p of g.obj.path)assert.ok(p.x>=35&&p.x<=1165&&p.y>=45&&p.y<=675);
      if(g.rule==='siege'){
        const anchor=g.enemies.find(e=>e.task==='anchor');
        const flag=g.enemies.find(e=>e.task==='flag');
        assert.ok(distance(anchor,flag)>=189,'opening shield anchor overlaps flagship');
      }
      if(g.obj.points.length===2)assert.ok(distance(...g.obj.points)>=208);
      g.sent=stage.enemies.length;
      for(let step=0;step<48;step++){
        if(g.objective)move(g,g.objective);
        if(g.rule==='survey')Obj.scan(g);
        for(const e of [...g.enemies])if(e.hp&&!e.invulnerable)g.damage(e,1e4);
        g.enemies=g.enemies.filter(e=>e.hp>0);
        g.cleared=g.enemies.length===0;
        if(g.rule==='mines'&&g.obj.done===g.obj.q&&g.threats.length){
          assert.equal(Obj.tick(g,dt),false,'stay in play until the final blast');
          g.threats=[];
        }
        if(Obj.tick(g,.75))break;
        inspect(g);
      }
      assert.ok(g.obj.finished,'unreachable mission '+(m.id+1)+' stage '+(index+1));
      assert.equal(g.objective,null);assert.equal(g.hint.ratio,1);
    }
  }
  assert.deepEqual([...seen].sort(),Object.keys(rules).sort());
  console.log('Objective fixtures passed for %d missions, %d stages, %d rules.',missions.length,count,seen.size);
}
// Simulated combat, unmodified weapons, position, damage and progression.
// The long route uses no account-wide upgrades and skips menu reading time.
function fly(g,whole=false){
  const priority=['fire','armor','rate','wing','repair','scope','shatter','echo','relay','wall','arc','cell'];
  let resumed=false;
  const frames=60*180*(whole?g.mission.stages.length:1);
  for(let i=0;i<frames;i++){
    if(g.flight==='upgrade')g.choose(priority.find(k=>g.offer.includes(k))||g.offer[0]);
    if(whole&&g.flight==='transit')assert.ok(g.jump());
    if(g.flight==='jump'){g.tick(dt);continue;}
    if(g.flight!=='battle')break;
    if(!resumed&&g.time>4){g=restore(g);resumed=true;}
    if(!g.p.cool.scan&&(g.rule!=='survey'||g.obj.points.some(p=>distance(g.p,p)<=p.r)))g.cast('scan');
    if(!g.p.cool.drone&&g.p.energy>51)g.cast('drone');
    if(!g.p.cool.shield&&g.p.energy>25)g.cast('shield');
    if(!g.p.cool.pulse&&g.p.energy>38&&g.enemies.some(e=>distance(g.p,e)<250))g.cast('pulse');
    g.tick(dt);
    if(i%60===0)inspect(g);
  }
  assert.ok(g.flight==='victory'||(!whole&&g.flight==='transit'),
    g.mission.title+' / '+(g.index+1)+' '+g.flight+' '+g.reason);
  return g.t;
}
checkSurvey();checkRescue();checkPositions();checkEnemies();checkAllies();
solveAll();
const smoke=Object.keys(rules).map(k=>{
  const index=k==='boss'?missions.find(m=>m.rule===k).stages.length-1:0;
  return [k,Number(fly(make(k,index,'story')).toFixed(1))];
});
console.log('Assisted story smoke route (simulated seconds)',Object.fromEntries(smoke));
if(process.argv.includes('--all')){
  const times=missions.map(m=>fly(new Flight({id:m.id,difficulty:'story',assist:true}),true));
  const seconds=times.reduce((sum,t)=>sum+t,0);
  console.log('Assisted story flights completed: %d. Simulated combat minutes: %s.',
    times.length,(seconds/60).toFixed(1));
}
