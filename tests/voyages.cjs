'use strict';
// node tests/voyages.cjs [--all | --matrix] [--normal | --ace] [--dodge] [--escort] [--detail]
const assert=require('node:assert/strict');
require('../flight/campaign.js');
const {missions:all,rules}=AstraCampaign;
const old=all.map(m=>m);
const original=JSON.stringify(all);
require('../flight/voyages.js');
const V=AstraVoyages;
assert.equal(JSON.stringify(all),original,'the script may not implicitly append missions');
V.install();
V.install();
const {missions}=V;
assert.equal(missions.length,48);
assert.equal(all.length,120);
assert.equal(JSON.stringify(all.slice(0,72)),original);
assert.ok(old.every((m,i)=>all[i]===m));

for(const name of ['core','weapons','foes','objectives','weather'])require('../flight/'+name+'.js');
const {Flight,distance}=AstraCore;
const dt=1/60;
const flags=new Set(process.argv.slice(2));
const duration=t=>+(t/60).toFixed(2);
const round=n=>+n.toFixed(2);
const sum=xs=>xs.reduce((a,n)=>a+n,0);
const mean=xs=>round(sum(xs)/Math.max(1,xs.length));
const normalForms=['fan','wedge','line','cross','spiral','pincer'];
const fighters=['scout','lancer','warden','gunner','splitter','mine','weaver','carrier'];
const lengths={survey:[3,7],salvage:[4,10],rescue:[4,8],convoy:[4,10],capture:[2,5],intercept:[4,10],
  mines:[4,9],escort:[5,11],siege:[2,5],defense:[1,1],hunt:[1,1],boss:[1,1]};
const stamp=(m,i)=>m.id+' '+m.title+' / '+(i+1);
const maskAt=(bits,i)=>bits>>(i===1?0:1)&1;
function audit(){
  const lines=new Set(),unique=new Set(),prompts=new Set(),choices=new Set(),range=[];
  const census={},formations={},weather={};
  let count=0;
  const marked=[0,0];
  for(const m of old)for(const [i,s] of m.stages.entries()){
    assert.equal(V.stage({mission:m,route:{1:1,5:1}},i),s);
    assert.equal(V.decide({mission:m},i,0),false);
    unique.add(s.enemies.join(','));
  }
  for(const field of ['title','brief','outro'])assert.equal(new Set(all.map(m=>m[field])).size,120,field);
  for(const [n,m] of missions.entries()){
    const id=n+72,sector=Math.floor(n/4);
    assert.equal(m,all[id]);assert.equal(m.id,id);assert.equal(m.sector,sector);assert.equal(m.slot,6+n%4);
    assert.ok(m.voyage&&m.stages.length===10);assert.equal(m.rule,m.stages[0].rule);
    const guard=all[sector*6+5], hasBoss=n%4===3;
    assert.equal(m.boss,hasBoss?guard.boss:null);
    assert.equal(m.bossName,hasBoss?guard.bossName:null);
    const g={mission:m}, base=JSON.stringify(m);
    for(let i=0;i<10;i++){
      const msg=stamp(m,i), a=V.stage({mission:m},i),b=V.stage({mission:m,route:{1:1,5:1}},i);
      assert.equal(a,m.stages[i]);
      if([1,5].includes(i)){
        assert.ok(a.question&&a.choices?.length===2,msg);
        prompts.add(a.question);
        for(const [side,option] of a.choices.entries()){
          assert.ok(option.name&&option.tip);choices.add(option.name);
          assert.ok(V.decide(g,i,side));
          assert.equal(g.route[i],side);
          for(const j of [i+1,i+2])assert.ok(option.tip.includes(rules[V.stage(g,j).rule].name),msg);
          const elite=V.stage(g,i+1).elite||V.stage(g,i+2).elite;
          assert.equal(option.tip.includes('精英'),elite,msg);
          if(elite)marked[side]++;
        }
        assert.equal(a.choices.filter(x=>x.tip.includes('精英')).length,1,msg);
        for(const key of [false,'1',null,-1,2,.5,NaN])assert.equal(V.decide(g,i,key),false);
        assert.equal(g.route[i],1);
      }else{
        assert.equal(a.choices,undefined);assert.equal(V.decide(g,i,0),false);
      }
      const fork=[2,3,6,7].includes(i);
      if(fork){
        for(const k of ['rule','formation','hazard','tactic'])assert.notEqual(a[k],b[k],msg+' '+k);
      }else if(i===4||i===8){
        assert.equal(a.enemies,b.enemies);assert.notEqual(a.story,b.story,msg);
      }else assert.equal(a,b);
      for(const s of fork?[a,b]:[a]){
        assert.ok(s.story&&rules[s.rule]&&AstraWeather.names[s.hazard],msg);
        assert.equal(s.rule==='boss',hasBoss&&i===9,msg);
        assert.ok(normalForms.includes(s.formation),msg);
        assert.equal(s.formation,s.formations[0]);
        assert.ok(s.formations.every(f=>normalForms.includes(f)));
        assert.ok(new Set(s.formations).size>=3);
        assert.equal(s.formations.length*6,s.enemies.length);
        const [min,max]=lengths[s.rule];
        assert.ok(Number.isInteger(s.quota)&&s.quota>=min&&s.quota<=max,msg);
        assert.ok(s.enemies.length%6===0&&s.enemies.every(e=>fighters.includes(e)),msg);
        const order=s.enemies.join(',');
        assert.equal(unique.has(order),false,'recycled enemy order '+msg);
        unique.add(order);
        census[s.rule]=(census[s.rule]||0)+1;
        formations[s.formation]=(formations[s.formation]||0)+1;
        weather[s.hazard]=(weather[s.hazard]||0)+1;
        count++;
      }
    }
    for(let path=0;path<4;path++){
      const game={mission:m,route:{}}, seq=[], forms=[],hazards=[];
      for(let i=0;i<10;i++){
        const s=V.stage(game,i);
        assert.notEqual(seq.at(-1),s.rule,stamp(m,i));
        seq.push(s.rule);forms.push(s.formation);hazards.push(s.hazard);
        if(s.choices)assert.ok(V.decide(game,i,maskAt(path,i)));
      }
      range.push(new Set(seq).size);lines.add(seq.join('/'));
      assert.ok(new Set(forms).size>=3,m.title);
      assert.ok(new Set(hazards).size>=3,m.title);
    }
    assert.equal(JSON.stringify(m),base,'route choices mutated the campaign');
  }
  assert.deepEqual(Object.keys(census).sort(),Object.keys(rules).sort());
  assert.equal(count,672);assert.equal(lines.size,192);assert.deepEqual(marked,[48,48]);
  assert.equal(prompts.size,96);assert.equal(choices.size,192);
  assert.ok(Math.min(...range)>=7);
  console.log('Data', {encounters:count,itineraries:lines.size,distinctRules:[Math.min(...range),Math.max(...range)],
    questions:prompts.size,choices:choices.size,census,formations,weather});
}

function connect(){
  const probe=new Flight({id:72});
  probe.index=2;probe.route={1:1};probe.initStage();
  assert.equal(probe.rule,V.stage(probe,2).rule);
  assert.equal(probe.stage,V.stage(probe,2));
  console.log('Using native stage selection and native save restoration.');
}
function roundtrip(g){
  const data=g.state();
  data.mission={id:g.mission.id};delete data.stage;delete data.sector;delete data.mode;
  const h=Flight.restore(data,()=>{});
  assert.ok(h);
  assert.deepEqual(h.route,g.route);
  assert.equal(h.stage,g.stage);
  assert.equal(h.rule,g.rule);
  assert.deepEqual(h.obj,g.obj);
  assert.deepEqual(h.up,g.up);
  assert.deepEqual(h.hint,g.hint);
  assert.deepEqual(h.objective,g.objective);
  return h;
}
const priority=['fire','wing','rate','armor','repair','relay','scope','shatter','echo','wall','arc','cell','critical'];
function controls(g){
  const p=g.p;
  if(!p.cool.scan&&(g.rule!=='survey'||g.obj.points.some(q=>distance(p,q)<=q.r)))g.cast('scan');
  if(!p.cool.drone&&p.energy>=51)g.cast('drone');
  if(!p.cool.shield&&p.energy>=25)g.cast('shield');
  if(!p.cool.pulse&&p.energy>=38&&g.enemies.some(e=>distance(p,e)<250))g.cast('pulse');
}
function steer(g){
  // Inputs only. The assist pilot follows objectives but does not leave a
  // marked flare by itself. Dodge the line, then hand back the controls.
  if(g.p.barrier>.45||g.p.ghost>.45)return;
  const flare=g.threats.find(a=>a.label==='恒星耀斑'&&a.time<=.84&&a.time>0&&
    Math.abs(g.p.y-a.ty)<a.width+g.p.r+34);
  if(flare)return {x:0,y:flare.ty>360?-1:1};
}
function fly(m,bits,difficulty,variant,dodge=false,power='balanced'){
  let g=new Flight({id:m.id,assist:true,difficulty,variant});
  if(power!==g.p.power)g.pilotPower(power);
  const scenes=[], startPower=g.p.power;
  for(let i=0;i<10;i++){
    const msg=stamp(m,i);
    assert.equal(g.index,i,msg);
    assert.equal(g.stage,V.stage(g,i),msg);
    assert.equal(g.rule,g.stage.rule,msg);
    assert.equal(g.p.power,startPower,msg);
    const opened=g.totalKills;
    let cut=false;
    while(g.time<240){
      if(g.flight==='upgrade')assert.ok(g.choose(priority.find(k=>g.offer.includes(k))||g.offer[0]));
      if(g.flight!=='battle')break;
      if(!cut&&g.time>=3.5&&[2,7].includes(i)){g=roundtrip(g);cut=true;}
      controls(g);
      const sent=g.sent;
      g.tick(dt,dodge?steer(g):undefined);
      if(g.sent>sent){
        const angle=g.stage.formations[Math.floor(sent/6)];
        const fresh=g.enemies.find(e=>e.formation&&e.age<=dt);
        if(fresh)assert.equal(fresh.formation,angle,msg);
      }
    }
    if(g.flight==='battle')assert.fail('timeout '+msg+' '+g.rule+' '+JSON.stringify(g.hint));
    const scene={index:i,rule:g.rule,time:round(g.time),kills:g.totalKills-opened};
    scenes.push(scene);
    if(g.flight==='defeat')break;
    assert.equal(g.flight,i===9?'victory':'transit',msg);
    assert.ok(g.obj.finished);assert.equal(g.hint.ratio,1);
    if(i===9)break;
    if(g.stage.choices){
      g=roundtrip(g);
      assert.equal(g.route?.[i],undefined);
      assert.equal(g.jump(),false,'unresolved route must stop the jump');
      assert.ok(g.decide(maskAt(bits,i)));
      assert.equal(g.decide(maskAt(bits,i)),false);
      g=roundtrip(g);
    }
    const up={...g.up},lv=g.level;
    assert.ok(g.jump());
    if(i===1||i===5)g=roundtrip(g);
    for(let t=0;g.flight==='jump'&&t<90;t++)g.tick(dt);
    assert.equal(g.flight,'battle');assert.deepEqual(g.up,up);assert.equal(g.level,lv);
  }
  return {id:m.id,title:m.title,bits,variant,won:g.flight==='victory',index:g.index,rule:g.rule,reason:g.reason,
    seconds:round(g.t),kills:g.totalKills,level:g.level,hurt:round(g.stats.hurt),peak:g.stats.peak,scenes};
}
function simulate(){
  const difficulty=flags.has('--ace')?'ace':flags.has('--normal')?'normal':'story';
  const matrix=flags.has('--matrix'),full=flags.has('--all')||matrix;
  const picks=full?missions:missions.filter((m,i)=>[0,15,22,31,40,47].includes(i));
  const flights=[],second=[];
  for(const [i,m] of picks.entries()){
    for(const bits of matrix?[0,1,2,3]:[i%4]){
      const f=fly(m,bits,difficulty,(i+bits)%3);
      flights.push(f);
      if(flags.has('--detail')||!f.won)console.log(f.id,f.title,bits,f.variant,f.won?'won':f.reason,f.index,f.rule,f.seconds,f.level,f.kills);
      if(!f.won&&flags.has('--dodge')){
        const retry=fly(m,bits,difficulty,f.variant,true);
        second.push(retry);
        console.log('With flare evasion',retry.id,retry.won?'won':retry.reason,retry.seconds);
      }
    }
  }
  const won=flights.filter(x=>x.won), times=won.map(f=>f.seconds),scenes=won.flatMap(f=>f.scenes);
  assert.ok(won.length,'no successful voyages in this batch');
  console.log('Assisted simulation', {difficulty,attempts:flights.length,victories:won.length,combatMinutes:duration(sum(times)),
    routeMinutes:[duration(Math.min(...times)),duration(Math.max(...times))],meanStageSeconds:mean(scenes.map(s=>s.time)),
    level:[Math.min(...won.map(f=>f.level)),Math.max(...won.map(f=>f.level))],peak:Math.max(...flights.map(f=>f.peak)),
    kills:sum(won.map(f=>f.kills)),meanHurt:mean(won.map(f=>f.hurt)),
    byRule:Object.fromEntries(Object.keys(rules).map(rule=>[rule,mean(scenes.filter(s=>s.rule===rule).map(s=>s.time))]))});
  if(matrix)for(let i=0;i<4;i++){
    const ok=won.filter(f=>f.bits===i);
    console.log('Decisions',maskAt(i,1),maskAt(i,5),'wins',ok.length,'combat minutes',duration(sum(ok.map(f=>f.seconds))));
  }
  if(second.length){
    const recovered=second.filter(f=>f.won);
    console.log('Replays with movement (first-attempt defeats only)',{attempts:second.length,recovered:recovered.length,
      combatMinutesWithoutDefeats:duration(sum(times)+sum(recovered.map(f=>f.seconds)))});
  }
  if(flags.has('--escort')){
    for(const power of ['balanced','combat','guard'])for(let variant=0;variant<3;variant++){
      const f=fly(all[117],1,'ace',variant,true,power);
      console.log('Escort strategy',power,variant,f.won?'won':f.reason,f.seconds);
    }
  }
  if(difficulty==='story')assert.equal(won.length,flights.length);
}
audit();connect();simulate();
