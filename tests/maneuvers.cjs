'use strict';
const assert=require('node:assert/strict');
require('./tempo.cjs');
const {Flight}=AstraCore,O=AstraObjectives;
function create(rule){
  const mission=AstraCampaign.missions.find(m=>m.rule===rule);
  return new Flight({id:mission.id,practice:true,drill:true});
}
function center(g,p){g.p.x=p.x;g.p.y=p.y}
{
  const g=create('convoy');g.p.energy=22;g.p.cool.dash=2;
  g.pilotPower('cruise');center(g,g.obj.points[0]);O.tick(g,.01);
  assert.equal(g.maneuvers.slip,1);assert.equal(g.p.energy,34);assert.equal(g.p.cool.dash,0);
  assert.equal(Flight.restore(g.state(),()=>{}).maneuvers.slip,1);
}
{
  const g=create('capture');center(g,g.obj.points[0]);
  g.cast('shield');O.tick(g,.1);
  assert.equal(g.maneuvers.uplink,1);
  assert(Math.abs(g.obj.progress*g.obj.link-.165)<.0001);
  O.tick(g,.1);assert.equal(g.maneuvers.uplink,1)
}
{
  const g=create('salvage');g.p.shield=8;g.cast('scan');center(g,g.obj.points[0]);
  O.tick(g,.01);assert.equal(g.p.shield,19);assert.equal(g.maneuvers.recycle,1);
}
for(const rule of ['defense','escort']){
  const g=create(rule);g.obj.ally.hp-=90;const hp=g.obj.ally.hp;center(g,g.obj.ally);
  g.pilotPower('guard');assert(g.cast('shield'));assert.equal(g.obj.ally.hp,hp+32);
  assert(!g.cast('shield'));assert.equal(g.obj.ally.hp,hp+32);
}
for(const scan of [true,false]){
  const g=create('mines'),mine=g.enemies.find(e=>e.task==='ordnance');
  center(g,mine);if(scan)g.cast('scan');g.cast('pulse');
  assert.equal(mine.hp,0);assert.equal(!!g.maneuvers.disarm,scan);
  assert.equal(g.threats.some(a=>a.label==='地雷'),!scan);
}
{
  const g=create('hunt');assert(g.drill);g.finishStage();assert.equal(g.flight,'victory');
  const live=new Flight({id:0,practice:false,drill:true});assert(!live.drill);live.finishStage();assert.equal(live.flight,'transit');
}
console.log('5 tactical interactions across 6 objectives, drill isolation and restore OK');
