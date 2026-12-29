'use strict';
// Settlement fixtures exercise real profile accounting and migration. They do not measure play time.
const assert=require('node:assert/strict'),db=new Map;
globalThis.window={};
globalThis.localStorage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
for(const m of ['campaign','voyages','core','weapons','foes','weather','objectives','save'])require('../flight/'+m+'.js');
const S=AstraSave,blank=S.dump(),read=()=>JSON.parse(S.dump());
function close(id,{practice=false,stars=1,t=40,score=900,variant=0,route={},difficulty='normal'}={}){
  const g=new AstraCore.Flight({id,practice,variant,difficulty});
  g.route={...route};g.index=g.mission.stages.length-1;g.initStage();
  g.time=g.t=t;g.finishStage();assert.equal(g.flight,'victory');
  g.p.hp=stars===1?20:g.p.maxHp;g.stats.hurt=48;g.topCombo=stars===3?9:2;
  g.score=score;g.totalKills=23;return S.seal(g)
}
function bad(mutator){
  const before=S.dump(),copy=JSON.parse(before);mutator(copy.profile);
  assert.throws(()=>S.importSave(JSON.stringify(copy)));
  assert.equal(S.dump(),before);assert.equal(S.volatile,false)
}
for(const id of [-1,0,1,11,13,2.5,'0',undefined,NaN,Infinity,null])assert.equal(S.equip(id),false);
assert.equal(close(0,{practice:true,stars:3}).bonus,0);
assert.equal(S.finish(1).open,false);assert.equal(S.data.stats.missions,0);
const first=close(0,{variant:1});assert.equal(first.bonus,3);assert(first.newSector&&first.high);
assert(S.finish(1).open);assert(!S.equip(1));assert.equal(S.data.bank,3);
assert.equal(close(0,{stars:3,t:50,score:420}).bonus,2);assert.equal(S.data.bank,5);
assert(S.finish(1).available);assert(S.equip(1));assert(!S.equip(1));assert.equal(S.data.bank,0);
assert(S.equip(0));assert(S.equip(1));assert.equal(S.data.bank,0);
const high=close(0,{variant:2,t:43,score:1200,difficulty:'ace'});
assert(high.high&&!high.newSector);assert.equal(high.bonus,0);assert.equal(high.score,1680);
assert(S.equip(0));assert.equal(close(0,{variant:0,t:36,score:1150,stars:3}).high,false);
const rec=S.data.records[0];assert.equal(rec.stars,3);assert.equal(rec.time,36);assert.equal(rec.weapon,2);
assert.deepEqual(rec.best,{weapon:2,difficulty:'ace',kills:23,combo:2,time:43,paint:1});
const v4=read();assert.equal(v4.version,4);
assert.equal(S.importSave(JSON.stringify(v4)),true);
assert.deepEqual(S.data.records[0],rec);assert(S.finish(1).owned);
for(const mutate of [
  p=>p.paint.owned.push(1),p=>p.paint.owned.push(2),p=>p.paint.owned.push(0),
  p=>p.paint.active=2,p=>p.paint.owned=['1'],p=>delete p.paint,p=>p.bank++,p=>delete p.earned,
  p=>p.records[0].best.paint=4,p=>p.records[0].best.difficulty=['ace'],p=>p.records[0].best.weapon=0,
  p=>p.records[0].best.time=0,p=>p.records[0].best.combo=-1,p=>p.records[0].routes=1
])bad(mutate);
const old=read();old.version=old.profile.version=3;delete old.profile.paint;old.profile.bank=old.profile.earned;
delete old.profile.records[0].best;assert(S.importSave(JSON.stringify(old)));
assert.deepEqual(S.data.paint,{active:0,owned:[]});assert.equal(S.finish(1).available,true);
assert.equal(S.data.records[0].best,undefined);assert.equal(close(0,{score:1}).high,false);
assert.equal(S.data.records[0].best,undefined);assert(close(0,{score:2000}).high);
assert.equal(S.data.records[0].best.weapon,0);
console.log('PASS practice exclusion, single deduction, swap, high score, migration, malformed imports');
S.importSave(blank);
let routes=0;
for(const [a,b] of [[1,0],[0,1],[1,1],[0,0],[1,0]]){
  const v=close(72,{route:{1:a,5:b}});
  assert.equal(v.newSector,!routes);if(routes)assert.equal(v.bonus,0);
  routes|=1<<(2*a+b);assert.equal(S.data.records[72].routes,routes);
  assert(S.finish(1).open);assert.equal(S.unlocked(),0);
}
assert.equal(routes,15);assert.equal(S.data.stats.missions,5);
bad(p=>p.records[72].routes=16);bad(p=>p.records[72].routes=1.5);
assert(S.importSave(S.dump()));assert.equal(S.data.records[72].routes,15);
console.log('PASS four routes, voyage-only discovery, bad route masks');
S.importSave(blank);
for(let i=0;i<120;i++)assert.equal(close(i).stars,1);
assert.equal(S.data.earned,408);assert.equal(S.data.bank,408);
for(const k of Object.keys(AstraCore.masters)){
  for(let i=0;i<5;i++)assert(S.buy(k));
  assert.equal(S.buy(k),false)
}
assert.equal(S.invested,90);
for(let id=12;id>0;id--)assert(S.equip(id));
assert.equal(S.data.bank,2);assert.equal(S.data.paint.owned.length,12);
assert(S.importSave(S.dump()));assert.equal(S.data.bank,2);
assert(S.refund());assert(S.refund());assert.equal(S.data.bank,92);assert.equal(S.invested,0);
assert.equal(S.data.paint.active,1);assert.equal(S.data.paint.owned.length,12);
for(let i=0;i<120;i++)assert.equal(close(i,{stars:3}).bonus,2);
assert.equal(S.data.earned,648);assert.equal(S.data.bank,332);
assert(S.importSave(S.dump()));assert.equal(S.data.bank,332);assert(S.finish(1).active);
console.log('PASS 120 one-star awards 408, upgrades 90, liveries 316, free balance 2; three stars 648');
