'use strict';
// node tests/trajectory.cjs. The storage service and snapshots run in memory.
const assert=require('node:assert/strict');
const db=new Map();
globalThis.window={};
globalThis.localStorage={
  getItem:key=>db.get(key)??null,
  setItem:(key,value)=>db.set(key,String(value))
};
for(const name of ['campaign','voyages','core','foes','weather','weapons','objectives','save']){
  require('../flight/'+name+'.js');
}
const {Flight,distance}=AstraCore,dt=1/60;
const fresh=(id,index=0,emit=()=>{})=>{
  const g=new Flight({id,practice:true},emit);
  if(index){g.index=index;g.initStage();}
  return g;
};
function roundTrip(g,emit=()=>{}){
  assert.ok(AstraSave.suspend(g));
  const copy=AstraSave.resume(true,emit);
  assert.ok(copy);
  assert.deepEqual(copy.obj,g.obj);
  assert.deepEqual(copy.hazards,g.hazards);
  return copy;
}
function through(g,point,offset=0){
  const half=(172+35*(g.up.blink||0))/2;
  assert.ok(point.x-half>=35&&point.x+half<=1165);
  Object.assign(g.p,{x:point.x-half,y:point.y+offset,dirX:1,dirY:0});
  assert.ok(distance(g.p,point)>point.r);
  assert.ok(g.cast('dash'));
  assert.ok(distance(g.p,point)>point.r);
}
// Both ends of a dash can be outside a gate. The exact segment, not an infinite
// line or an inflated pickup circle, determines contact with a live objective.
for(const blink of [0,2]){
  for(const offset of [0,78,79]){
    let g=fresh(10);
    if(blink)g.up.blink=blink;
    const point=g.obj.points[0];
    through(g,point,offset);
    g=roundTrip(g);
    g.tick(dt);g.tick(dt);
    const contacts=Number(offset<=point.r);
    assert.equal(g.obj.done,contacts);
    assert.equal(g.maneuvers.slip||0,contacts);
    assert.equal(g.p.cool.dash===0,!!contacts);
    if(contacts){
      assert.ok(g.obj.relay);
      const lock=g.obj.lock;
      through(g,g.obj.relay);
      g=roundTrip(g);
      g.tick(dt);
      assert.ok(g.obj.lock<lock);
      assert.equal(g.obj.relay,null);
      assert.equal(g.maneuvers.slip,1);
    }
  }
}
{
  const g=fresh(10),point=g.obj.points[0];
  Object.assign(g.p,{x:point.x+130,y:point.y,dirX:1,dirY:0});
  g.cast('dash');g.tick(dt);
  assert.equal(g.obj.done,0,'collinear target behind the pilot');
}
// A single crossing can recover multiple active pieces but cannot claim a new
// wave or an evacuation ring that had not opened when the pilot crossed it.
for(const id of [2,6]){
  let g=fresh(id);
  const scrap=g.rule==='salvage';
  if(scrap){g.p.shield=0;assert.ok(g.cast('scan'));}
  through(g,g.obj.points[0]);g=roundTrip(g);
  g.tick(dt);g.tick(dt);
  assert.equal(g.obj.done,1);
  if(scrap){assert.equal(g.maneuvers.recycle,1);assert.ok(g.p.shield>=11&&g.p.shield<12);}
}
{
  let g=fresh(6);
  // Controlled geometry for two simultaneous salvage markers, then another pair.
  const o=g.obj;
  o.points[0].x=500;o.points[1].x=700;
  o.points[0].y=o.points[1].y=380;
  o.path[2]={x:600,y:380};o.path[3]={x:850,y:380};
  g.sent=g.stage.enemies.length;g.up.blink=3;
  g.cast('scan');through(g,{x:600,y:380,r:62});
  g.tick(dt);g.tick(dt);
  assert.equal(o.done,2);assert.equal(o.points.length,2);
  assert.equal(g.maneuvers.recycle,2);
  g.p.x=600;g.tick(dt);
  assert.equal(o.done,3);
  o.exit.x=850;o.exit.y=380;g.p.cool.dash=0;
  through(g,o.points[0]);g.tick(dt);
  assert.ok(o.exiting);assert.equal(g.flight,'battle');
  g.p.cool.dash=0;through(g,o.exit);
  g=roundTrip(g);g.tick(dt);
  assert.equal(g.flight,'transit');
  assert.equal(g.maneuvers.recycle,4);
  assert.ok(g.jump());g=roundTrip(g);
  while(g.flight==='jump')g.tick(dt);
  assert.equal(g.index,1);assert.equal(g.flight,'battle');
  assert.equal(g.obj.done,0);assert.ok(!g.obj.exiting&&!g.obj.exit.crossed);
}
for(const id of [1,9]){
  const g=fresh(id);
  g.up.blink=3;
  const point=g.obj.points[0];
  through(g,point);
  if(g.rule==='survey')g.cast('scan');
  g.tick(dt);
  assert.equal(g.obj.done,0);
  assert.equal(g.obj.progress,0);
  assert.equal(g.obj.points[0].crossed,undefined);
}
// Two mines are 217 units apart at the start of 08 / 02. A secondary arc
// should never detonate a mine that was hit by the same primary pulse.
for(const reverse of [false,true]){
  for(const scan of [false,true]){
    const g=fresh(7,1);
    if(reverse)g.enemies.reverse();
    const [a,b]=g.enemies;
    assert.ok(distance(a,b)<255);
    Object.assign(g.p,{x:(a.x+b.x)/2,y:(a.y+b.y)/2});
    if(scan)g.cast('scan');
    assert.ok(g.cast('pulse'));
    assert.equal(a.hp+b.hp,0);
    assert.equal(g.maneuvers.disarm||0,scan?2:0);
    assert.equal(g.threats.filter(t=>t.label==='地雷').length,scan?0:2);
  }
}
{
  const g=fresh(0);
  const a=g.spawn('scout',600,300),b=g.spawn('carrier',600,104);
  assert.ok(distance(a,b)<255&&distance(g.p,b)>270+b.r);
  g.cast('scan');g.cast('pulse');
  assert.equal(a.hp,0);assert.ok(b.hp>0&&b.hp<b.max,'chain still reaches outside the initial pulse');
}
// Reflection responds to the well once every .36 s, and independently to
// simultaneous enemy projectiles. A save between hits must retain the interval.
for(const wall of [0,1,2]){
  let hits=0,damage=0;
  const emit=e=>{if(e.kind==='reflect'){hits++;damage+=e.amount;}};
  let g=fresh(25,0,emit);
  assert.equal(g.stage.hazard,'gravity');
  if(wall)g.up.wall=wall;
  Object.assign(g.p,{x:790,y:322,shield:0});
  g.cast('shield');
  for(let i=0;i<60;i++){
    if(i===8)g=roundTrip(g,emit);
    g.tick(dt);
  }
  assert.equal(hits,wall?3:0);
  assert.equal(damage,54*wall);
  assert.ok(g.p.shield>=12&&g.p.shield<18);
  assert.equal(g.kills,0);
  const before=g.p.shield;
  for(let i=0;i<2;i++)g.ordnance.push({x:g.p.x,y:g.p.y,r:4,vx:0,vy:0,life:1,amount:8});
  g.tick(dt);
  assert.ok(g.p.shield>=before+8);
  assert.equal(hits,wall?5:0);
}
{
  const g=fresh(25);
  Object.assign(g.p,{x:790,y:322,ghost:0});
  for(let i=0;i<60;i++)g.tick(dt);
  assert.equal(g.stats.hurt,27,'unshielded well contact maintains the existing damage rate');
}
console.log('OK: dash crossings, active-only pickups, save and jump, pulse order, gravity and independent blocks.');
