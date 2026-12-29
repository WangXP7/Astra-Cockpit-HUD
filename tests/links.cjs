'use strict';
const assert=require('node:assert/strict');
require('./tempo.cjs');
const {Flight,links,linked}=AstraCore;
function game(build){
  const g=new Flight({id:10,variant:0});
  if(build)for(const part of links.find(l=>l.key===build).parts)g.up[part]=1;
  g.p.gun=25;g.p.ghost=0;g.p.regen=10;
  return g;
}
for(const l of links){
  const g=game(l.key);assert(linked(g,l.key));
  delete g.up[l.parts[1]];assert(!linked(g,l.key));
}
{
  const g=game('breach'),target=g.spawn('carrier',595,300);
  g.p.gun=0;g.stats.shots=4;
  AstraWeapons.update(g,1/60);assert.equal(target.max-target.hp,28);
}
{
  const g=game('flux');g.spawn('carrier',610,365,{elite:true});g.cast('scan');
  const e=g.p.energy;assert(g.cast('pulse'));assert.equal(g.p.energy,e-24+5);
  assert(!g.cast('pulse'));assert.equal(g.p.energy,e-24+5);
}
{
  const g=game('aegis');g.p.barrier=.008;g.p.shield=14;
  g.ordnance=[{x:g.p.x+169,y:g.p.y},{x:g.p.x-172,y:g.p.y}];
  g.tick(1/60);assert.equal(g.p.shield,26);assert.equal(g.ordnance.length,0);
}
{
  const g=game('comet');g.spawn('scout',600,454);
  g.ordnance=[{x:624,y:520,r:4},{x:65,y:170,r:4}];g.p.cool.drone=11;
  assert(g.cast('dash'));assert.equal(g.p.cool.drone,7);assert.equal(g.ordnance.length,1);
}
{
  const g=game('triad');g.spawn('gunner',600,90);assert(g.cast('drone'));assert(g.cast('scan'));
  assert.equal(g.bullets.filter(b=>b.kind==='missile').length,2);
}
{
  let g=game();
  assert(!g.cast('landing'));g.p.energy=8;assert(!g.cast('pulse'));assert.equal(g.p.energy,8);
  g.xp=g.need;g.levelCheck();assert(!g.choose('bogus'));assert(!g.cast('scan'));
  for(let i=0;i<2;i++){
    const before=[...g.offer];assert(g.reroll());
    assert(g.offer.length===3&&g.offer.every(k=>!before.includes(k)));
    g=Flight.restore(g.state(),()=>{});assert.equal(g.rerolls,1-i);
  }
  assert(!g.reroll());const k=g.offer[0];assert(g.choose(k));assert(!g.choose(k));
}
console.log('5 paired upgrades, invalid actions, rerolls and restore OK');
