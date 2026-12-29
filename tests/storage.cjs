'use strict';
/* node tests/storage.cjs — browser storage in memory, no files or servers. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const prefix='astra.beacon.',current=prefix+'state',previous=prefix+'previous';
const names=['campaign','voyages','core','weapons','foes','weather','objectives','save'];
const sources=names.map(name=>
  new vm.Script(fs.readFileSync(path.join(__dirname,'..','flight',name+'.js'),'utf8'),{filename:name+'.js'}));
const encode=JSON.stringify,decode=JSON.parse;
const ports=[false,true,'voyage'],nothing=()=>{};
function tab(db=new Map(),limit={},scripts=sources){
  const log=[];
  const localStorage={
    getItem(k){if(limit.read)throw Error('Unavailable');return db.get(k)??null},
    removeItem(k){db.delete(k)},
    setItem(k,v){
      log.push(k);
      if(limit.write===k||limit.write==='*')throw Error('Quota exceeded');
      db.set(k,String(v));
    }
  };
  const env=vm.createContext({window:{},localStorage});
  for(const source of scripts)source.runInContext(env);
  const save=env.AstraSave;
  const game=(id=0,practice=false,config={})=>new env.AstraCore.Flight({id,practice,...config});
  return {db,log,save,game,env,ids:()=>ports.map(k=>save.summary(k)?.id??null)};
}
function advance(g,n){
  for(let i=0;i<n;i++)g.tick(1/60);
}
function win(t,id=0,practice=false){
  const g=t.game(id,practice);
  g.index=g.mission.stages.length-1;g.initStage();g.time=g.t=17;g.finishStage();
  return t.save.seal(g);
}
function seed(t){
  for(const [id,practice] of [[0,false],[73,true],[119,false]])assert.equal(t.save.suspend(t.game(id,practice)),true);
}
function legacy(){
  const t=tab();seed(t);win(t,0);
  t.save.buy('hull');t.save.buy('hull');
  t.save.suspend(t.game(1));
  t.save.suspend(t.game(5,true));
  const data=decode(t.save.dump());
  data.version=data.profile.version=2;
  for(const s of data.slots)s.version=2;
  return data;
}
function oldStore(data){
  const db=new Map([[prefix+'profile',encode(data.profile)]]);
  data.slots.forEach((v,i)=>db.set(prefix+['flight','sim','voyage'][i],encode(v)));
  return db;
}

function separation(){
  const t=tab();seed(t);
  const b=tab(t.db);
  assert.deepEqual(b.ids(),[0,73,119]);
  const p=encode(b.save.data);
  win(b,73,true);
  assert.deepEqual(b.ids(),[0,null,119]);
  assert.equal(encode(b.save.data),p);
  b.save.clear('voyage');
  assert.deepEqual(tab(b.db).ids(),[0,null,null]);
  for(let i=0;i<120;i++)win(b,i);
  const c=tab(t.db);
  assert.equal(c.save.unlocked(),71);
  assert.equal(Object.keys(c.save.data.records).length,120);
  const earned=c.save.data.earned;
  assert.equal(win(c,119).bonus,0);
  assert.equal(tab(c.db).save.data.earned,earned);
  const copy=tab();copy.save.importSave(c.save.dump());
  assert.equal(Object.keys(copy.save.data.records).length,120);
}
function phases(){
  const t=tab();
  let g=t.game(0);
  advance(g,30);g.cast('scan');g.cast('drone');advance(g,10);
  t.save.suspend(g);
  const continued=tab(t.db).save.resume(false,nothing);
  advance(continued,50);advance(g,50);
  assert.equal(encode(continued.p),encode(g.p));
  assert.equal(encode(continued.enemies),encode(g.enemies));
  for(let i=0;i<900&&g.flight==='battle';i++)g.tick(1/60);
  assert.equal(g.flight,'upgrade');assert.equal(g.reroll(),true);t.save.suspend(g);
  const offer=encode(g.offer);
  g=tab(t.db).save.resume(false);
  assert.equal(g.rerolls,1);assert.equal(encode(g.offer),offer);
  assert.equal(g.choose(g.offer[0]),true);
  // A real jump clock must survive the reload instead of starting the next
  // stage twice. Also verify both forks through the game's decision method.
  for(const side of [0,1]){
    let session=tab(),v=session.game(72);
    for(let i=0;i<9;i++){
      v.finishStage();session.save.suspend(v);
      session=tab(session.db);v=session.save.resume('voyage');
      assert.equal(v.flight,'transit');
      if(i===1||i===5){assert(v.fork);assert(v.decide(side));}
      assert(v.jump());advance(v,13);session.save.suspend(v);
      session=tab(session.db);v=session.save.resume('voyage');
      assert.equal(v.flight,'jump');advance(v,30);
      assert.equal(v.index,i+1);
      assert.equal(v.rule,session.env.AstraVoyages.stage(v).rule);
      if(i>=1)assert.equal(v.route[1],side);
      if(i>=5)assert.equal(v.route[5],side);
    }
  }
  const sim=t.game(5,true,{drill:true});
  sim.index=sim.simStart=3;sim.initStage();t.save.suspend(sim);
  const drill=tab(t.db).save.resume(true);
  assert.equal(drill.simStart,3);assert(drill.drill);
}
function migration(){
  const old=legacy();
  const db=oldStore(old),t=tab(db);
  assert.deepEqual(t.ids(),[1,5,119]);
  t.save.save();assert(db.has(current));
  t.save.clear(false);assert.deepEqual(tab(db).ids(),[null,5,119]);
  // Old keys left by an earlier build cannot restore a cleared checkpoint.
  assert(db.has(prefix+'flight'));
  const two=structuredClone(old);two.slots.pop();
  for(const slot of two.slots){
    delete slot.data.drill;delete slot.data.route;delete slot.data.maneuvers;delete slot.data.rerolls;
  }
  const b=tab(oldStore(two));
  assert.deepEqual(b.ids(),[1,5,null]);
  assert.equal(b.save.resume(true).rerolls,2);
  const independent=tab();
  independent.save.importSave(encode(old));
  assert.deepEqual(independent.ids(),[1,5,119]);
  b.save.importSave(encode(two));
  assert.deepEqual(tab(b.db).ids(),[1,5,null]);
  two.version=two.profile.version=1;delete two.profile.earned;
  for(const slot of two.slots)slot.version=1;
  b.save.importSave(encode(two));b.save.refund();
  assert.equal(b.save.data.bank,5);
  const future=oldStore(old);
  future.set(prefix+'profile',encode({...old.profile,version:99}));
  const locked=tab(future);
  assert(locked.save.volatile);assert(!locked.save.save());assert(!future.has(current));
}
function catalogue(){
  // Cover the first second of every stage, all decisions, and each simulator
  // launch position. No record, economy or game state is written to disk.
  const src=tab(),dst=tab();
  let checks=0;
  for(const m of src.env.AstraCampaign.missions){
    for(const [index] of m.stages.entries()){
      for(let path=0;path<(m.voyage&&index>=6?4:m.voyage&&index>=2?2:1);path++){
        const g=src.game(m.id,true,{variant:index%3,drill:index%2===1});
        if(m.voyage&&index>=2)g.route[1]=path&1;
        if(m.voyage&&index>=6)g.route[5]=path>>1;
        g.index=g.simStart=index;g.initStage();advance(g,60);
        assert(src.save.suspend(g));
        dst.save.importSave(src.save.dump());
        const resumed=dst.save.resume(true);
        assert.equal(resumed.mission.id,m.id);
        assert.equal(resumed.index,index);assert.equal(resumed.rule,g.rule);
        assert.equal(resumed.stage.hazard,g.stage.hazard);
        assert.equal(encode(resumed.route),encode(g.route));
        assert.equal(encode(resumed.hint),encode(g.hint));
        advance(g,1);advance(resumed,1);
        assert.equal(encode(resumed.enemies),encode(g.enemies));checks++;
      }
    }
  }
  console.log('Stage and branch round trips',checks);
}
function invalid(){
  const t=tab();seed(t);
  const active=t.game();
  advance(active,25);assert(active.enemies.length>0);t.save.suspend(active);
  const original=t.save.dump(),disk=t.db.get(current),writes=t.log.length;
  const cases=[
    ...['enemies','bullets','ordnance','drops','threats','hazards','offer','p','obj','stats','tech','up',
      't','time','sent','xp','level','score','need','seed','serial'].map(k=>d=>delete d.slots[0].data[k]),
    d=>delete d.version,d=>d.version=99,d=>d.schema='other',d=>delete d.slots,
    d=>d.profile.version=2,d=>d.slots[0].version=2,
    d=>d.slots.pop(),d=>d.slots[2]=d.slots[1],d=>d.slots[0].version=99,
    d=>d.profile.bank=-1,d=>d.profile.settings.fx=4,d=>d.profile.records[120]={score:0,stars:3,time:20},
    d=>d.profile.tech.hull=12,d=>d.profile.earned=4,d=>delete d.slots[1].data.p.y,
    d=>d.slots[0].data.flight='victory',d=>d.slots[0].data.drill=true,
    d=>{const s=d.slots[0].data;s.index=2;s.flight='transit'},
    d=>{const s=d.slots[0].data;s.flight='upgrade';s.offer=[];s.rerolls=0},
    d=>{const s=d.slots[0].data;s.flight='upgrade';s.offer=['fire','arc','unknown']},
    d=>{const s=d.slots[0].data;s.flight='upgrade';s.offer=['fire','arc','arc']},
    d=>{const s=d.slots[0].data;s.flight='upgrade';s.up.fire=4;s.offer=['fire','arc','wall']},
    d=>d.slots[0].data.p.x=-1,d=>d.slots[0].data.p.energy=101,
    d=>d.slots[0].data.p.hp=0,d=>d.slots[0].data.p.cool.drone=-1,
    d=>delete d.slots[0].data.p.cool.scan,d=>d.slots[0].data.p.power='removed',
    d=>d.slots[0].data.stats.picks=null,d=>d.slots[0].data.stats.hurt=-1,
    d=>d.slots[0].data.up.fire=5,d=>d.slots[0].data.tech.rail=6,
    d=>d.slots[0].data.sent=999,d=>d.slots[0].data.enemies[0].hp=null,
    d=>d.slots[0].data.enemies[0].kind='unknown',
    d=>d.slots[0].data.enemies.push(d.slots[0].data.enemies[0]),
    d=>d.slots[0].data.threats=[null],d=>d.slots[0].data.ordnance=[{}],
    d=>d.slots[0].data.hazards=[{}],d=>d.slots[0].data.bullets=[{}],
    d=>d.slots[0].data.drops=[{}],d=>d.slots[0].data.obj.q=999,
    d=>d.slots[2].data.route={1:1},d=>d.slots[2].data.rerolls=3,
    d=>{const s=d.slots[2].data;s.index=2;s.route={1:3}},
    d=>{const s=d.slots[2].data;s.index=6;s.route={1:0}}
  ];
  function reject(text,label){
    assert.throws(()=>t.save.importSave(text),label);
    assert.equal(t.save.dump(),original);assert.equal(t.db.get(current),disk);
    assert.equal(t.log.length,writes,'rejected import must not write storage');
  }
  for(const edit of cases){
    const d=decode(original);edit(d);reject(encode(d),String(edit));
  }
  for(const text of ['{','null','[]',' '.repeat(2000001)])reject(text,'malformed JSON or size');
  const malformedTargets=[
    ['survey',o=>o.path=[]],['survey',o=>o.points[0].r=-1],
    ['survey',o=>o.groups=[0]],['survey',o=>o.relay={}],
    ['survey',o=>o.done=.75],['survey',o=>o.lock=-2],['survey',o=>o.points=[]],
    ['escort',o=>o.done=1.2],['escort',o=>o.done=-.1],['escort',o=>o.ally.hp=0],
    ['defense',o=>o.ally.hp=o.ally.max+1],['escort',o=>o.raids=-1],['intercept',o=>o.missed=.25],
    ['rescue',o=>o.points=[]],['capture',o=>o.points=[]],['salvage',o=>o.points=[]],
    ['convoy',o=>o.points=[]],['survey',o=>o.opened=0],
    ['escort',o=>delete o.ally],['defense',o=>o.ally.kind='freighter'],
    ['rescue',o=>delete o.points[0].air],['salvage',o=>delete o.exit],
    ['intercept',o=>o.limit=0],['capture',o=>o.link=0]
  ];
  const other=tab();
  for(const [rule,edit] of malformedTargets){
    const mission=other.env.AstraCampaign.missions.find(m=>m.rule===rule);
    const g=other.game(mission.id,true);other.save.suspend(g);
    const d=decode(other.save.dump());edit(d.slots[1].data.obj);
    reject(encode(d),rule+' '+String(edit));
  }
  const good=t.save.dump(),future=decode(t.db.get(current));future.version=99;
  t.db.set(current,encode(future));
  const newer=tab(t.db);
  assert(newer.save.volatile);assert(!newer.save.save());
  assert.throws(()=>newer.save.importSave(good));
  assert.equal(t.db.get(current),encode(future));
  console.log('Rejected imports',cases.length+4+malformedTargets.length);
}
function recovery(){
  const old=legacy(),db=oldStore(old);db.set(prefix+'sim','{');
  const t=tab(db);assert.deepEqual(t.ids(),[1,null,119]);assert(t.save.warning);
  const safe=tab();safe.save.importSave(t.save.dump());assert.deepEqual(safe.ids(),[1,null,119]);
  t.save.save();win(t,1);
  assert.equal(tab(db).save.unlocked(),2);
  db.set(current,'{');
  const backup=tab(db);assert.equal(backup.save.unlocked(),2);assert(backup.save.warning);
  assert.deepEqual(backup.ids(),[null,null,119]);assert(backup.save.save());
  assert.equal(tab(db).save.unlocked(),2);
  const value=decode(db.get(current));value.slots[2].data.p.y=null;db.set(current,encode(value));
  const damaged=tab(db);assert(damaged.save.warning);assert.equal(damaged.save.unlocked(),2);
  safe.save.importSave(damaged.save.dump());
  db.set(current,'{');db.set(previous,'{');
  const noCopy=tab(db);assert(noCopy.save.volatile);assert(!noCopy.save.save());
  noCopy.save.importSave(safe.save.dump());
  assert.equal(tab(db).save.unlocked(),2);
}
function writeFailure(){
  const limit={},t=tab(new Map(),limit);seed(t);
  const before=t.db.get(current);limit.write=current;
  const fresh=tab();win(fresh,0);
  assert.throws(()=>t.save.importSave(fresh.save.dump()));
  assert.equal(t.db.get(current),before);assert.deepEqual(t.ids(),[0,73,119]);
  win(t,0);assert(t.save.volatile);assert(t.save.warning);
  assert.equal(t.save.data.bank,5);assert.deepEqual(t.ids(),[null,73,119]);
  const after=tab(t.db);assert.equal(after.save.data.bank,0);assert.deepEqual(after.ids(),[0,73,119]);
  const backup=tab();backup.save.importSave(t.save.dump());assert.equal(backup.save.data.bank,5);
  delete limit.write;assert(t.save.save());assert(!t.save.volatile);
  assert.deepEqual(tab(t.db).ids(),[null,73,119]);
  const damaged=new Map(t.db);damaged.set(current,'{');
  assert.deepEqual(tab(damaged).ids(),[null,73,119]);
  limit.write=previous;t.save.clear(true);assert.deepEqual(tab(t.db).ids(),[null,null,119]);
  assert(t.save.warning);
  const blocked=tab(new Map(),{read:true,write:'*'});
  const g=blocked.game();advance(g,60);assert(!blocked.save.suspend(g));
  assert(blocked.save.volatile);assert.equal(blocked.save.resume(false).t,g.t);
  const recovered=tab();recovered.save.importSave(blocked.save.dump());
  assert.equal(recovered.save.summary(false).time,g.t);
}
function twoTabs(){
  const a=tab();seed(a);
  const b=tab(a.db),old=a.save.resume(false),active=b.save.resume(false);
  const other=a.save.resume('voyage');
  advance(active,45);b.save.suspend(active);
  assert(a.save.refresh());assert(!a.save.refresh());
  assert(!a.save.suspend(old));assert(!a.save.clear(false,old));
  assert(a.save.warning);assert.equal(tab(a.db).save.summary(false).time,active.t);
  advance(other,20);assert(a.save.suspend(other));
  const saved=tab(a.db);assert.equal(saved.save.summary('voyage').time,other.t);
  win(b);a.save.data.settings.music=.25;assert(a.save.save());
  assert.equal(a.save.data.bank,5);
  assert.deepEqual(tab(a.db).ids(),[null,73,119]);
  assert.equal(tab(a.db).save.data.settings.music,.25);
  assert(!a.save.suspend(old));
  assert.equal(tab(a.db).save.summary(false),null);
  assert(a.save.buy('hull'));assert(b.save.buy('hull'));
  assert.equal(tab(a.db).save.data.bank,2);assert.equal(b.save.data.tech.hull,2);
}
for(const test of [separation,phases,migration,invalid,recovery,writeFailure,twoTabs,catalogue]){
  test();console.log('PASS',test.name);
}
// Optional and read-only. Execute archived local tags in a separate realm.
// The current engine sees only JSON returned by the old engine's own dump().
function history(){
  const {execFileSync}=require('node:child_process');
  let total=0;
  for(let minor=0;minor<=8;minor++){
    const tag='v2.'+minor+'.0';
    const scripts=names.filter(name=>minor>=6||name!=='voyages').map(name=>{
      const spec=tag+':flight/'+name+'.js';
      const code=execFileSync('git',['--no-optional-locks','--no-lazy-fetch','show',spec],{
        cwd:path.join(__dirname,'..'),encoding:'utf8',windowsHide:true
      });
      return new vm.Script(code,{filename:spec});
    });
    const src=tab(new Map(),{},scripts),dst=tab();
    let count=0;
    function migrate(g,where){
      const label=tag+' '+where;
      assert(src.save.suspend(g),label);
      dst.save.importSave(src.save.dump());
      const mode=g.practice?true:g.mission.voyage?'voyage':false;
      const resumed=dst.save.resume(mode);
      assert(resumed,label);
      for(const k of ['index','rule','flight','t','score','variant','difficulty','simStart']){
        assert.equal(resumed[k],g[k],label+' '+k);
      }
      assert.equal(resumed.mission.id,g.mission.id,label);
      assert.equal(resumed.p.hp,g.p.hp,label);
      assert.equal(resumed.obj.done,g.obj.done,label);
      if(g.route)assert.equal(encode(resumed.route),encode(g.route),label);
      if(g.boss){
        assert.equal(resumed.boss.phase,g.boss.phase,label);
        assert.equal(resumed.boss.modules??0,g.boss.modules??0,label);
        assert.equal(resumed.enemies.filter(e=>e.task==='module').length,g.boss.modules??0,label);
      }
      if(g.flight==='battle'){
        advance(resumed,30);assert(Number.isFinite(resumed.p.y),label);
      }else if(g.flight==='jump'){
        advance(resumed,45);assert.equal(resumed.index,g.index+1,label);
      }else if(g.flight==='upgrade'){
        assert.equal(encode(resumed.offer),encode(g.offer),label);
        assert(resumed.choose(resumed.offer[0]),label);
      }else if(g.flight==='transit'){
        assert(resumed.jump(),label);
      }
      total++;count++;
      return resumed;
    }
    const main=src.game();advance(main,40);migrate(main,'battle');
    for(let i=0;i<600&&main.flight==='battle';i++)main.tick(1/60);
    assert.equal(main.flight,'upgrade');migrate(main,'upgrade');
    main.choose(main.offer[0]);
    for(let i=0;i<1200&&main.flight==='battle';i++)main.tick(1/60);
    assert.equal(main.flight,'transit');migrate(main,'transit');
    main.jump();advance(main,17);migrate(main,'jump');
    win(src);assert(src.save.buy('hull'));
    const profile=src.save.dump();dst.save.importSave(profile);
    assert.equal(dst.save.data.bank,src.save.data.bank);
    assert.equal(dst.save.data.tech.hull,1);
    assert.equal(dst.save.unlocked(),1);
    // After sealing a slot use a fresh run. A stale pre-victory owner cannot overwrite it.
    assert(src.save.suspend(src.game(0)));
    total++;count++;
    const types=new Set();
    for(const m of src.env.AstraCampaign.missions){
      if(types.has(m.rule))continue;
      types.add(m.rule);
      const g=src.game(m.id,true,{variant:m.id%3});
      g.simStart=g.index=m.stages.length-1;
      g.initStage();advance(g,112);migrate(g,m.rule);
    }
    assert.equal(types.size,12);
    const escort=src.game(3,true);
    for(let i=0;i<1200&&Number.isInteger(escort.obj.done);i++){
      if(escort.flight==='upgrade')escort.choose(escort.offer[0]);
      escort.tick(1/60);
    }
    assert(escort.obj.done>0&&escort.obj.done<1,tag+' fractional escort');
    const ally=migrate(escort,'escort');
    assert(ally.obj.ally.hp>0);assert(ally.obj.progress>=escort.obj.progress);
    const boss=src.game(5,true,{difficulty:'story',assist:true});
    boss.simStart=boss.index=boss.mission.stages.length-1;
    boss.initStage();boss.pilotPower('combat');
    const phases=new Set();
    for(let i=0;i<60*140&&!['victory','defeat'].includes(boss.flight);i++){
      if(boss.flight==='upgrade'){
        const pick=['fire','armor','wing','rate','critical','relay'].find(k=>boss.offer.includes(k));
        boss.choose(pick||boss.offer[0]);
      }
      if(i%45===0)for(const k of ['scan','drone','shield','pulse'])boss.cast(k);
      boss.tick(1/60);
      const b=boss.boss;
      if(!b||phases.has(b.phase))continue;
      migrate(boss,'boss phase '+b.phase);
      if(minor<3)assert.equal(b.modules,undefined);
      if(b.modules){
        const copy=decode(src.save.dump());
        const part=copy.slots[1].data.enemies.find(e=>e.task==='module');
        const oldData=dst.save.dump();
        part.parent=0;
        assert.throws(()=>dst.save.importSave(encode(copy)));
        assert.equal(dst.save.dump(),oldData);
      }
      phases.add(b.phase);
    }
    assert.equal(phases.size,3,tag+' boss phases');
    if(minor>=6){
      const v=src.game(119);v.index=1;v.initStage();v.finishStage();assert(v.decide(1));v.jump();
      advance(v,53);migrate(v,'voyage');
    }
    const fromDisk=tab(new Map(src.db));
    assert.deepEqual(fromDisk.ids(),minor>=6?[0,5,119]:[0,5,null]);
    console.log(tag,count,'exports; fraction',escort.obj.done.toFixed(5),'boss phases',phases.size);
  }
  console.log('Read-only tag exports',total);
}
if(process.argv.includes('--history'))history();
