'use strict';
require('./tempo.cjs');const {Flight}=AstraCore;
let report=[];for(let id of [5,11,17,35,53,71])for(let variant=0;variant<3;variant++){
let g=new Flight({id,practice:true,variant,assist:true}),birth,phase=[],shots=0;
g.index=g.mission.stages.length-1;g.initStage();g.p.power="combat";
for(let i=0;i<60*240;i++){
if(g.flight==='upgrade'){let opts=['fire','wing','relay','armor','rate','scope','critical','echo','shatter','arc','cell','repair'];g.choose(opts.find(k=>g.offer.includes(k))||g.offer[0])}
if(g.flight!=='battle')break;
for(const k of ['scan','drone','shield','pulse'])if(!(i%8)&&!g.p.cool[k]&&g.p.energy>=AstraCore.skills[k].cost&&(k!=='pulse'||g.enemies.some(e=>AstraCore.distance(g.p,e)<260)))g.cast(k);
g.tick(1/60);
if(g.boss){birth??=g.t;phase[g.boss.phase-1]??=+(g.t-birth).toFixed(2);shots=Math.max(g.boss.mode,shots)}
if(g.bossSent&&!g.boss&&birth){report.push({id,v:variant,name:g.mission.boss,alive:+(g.t-birth).toFixed(2),phases:phase,shots,time:Math.round(g.t),hurt:Math.round(g.stats.hurt)});break}
}
if(!birth||g.boss)report.push({id,v:variant,reason:g.reason||g.flight,phases:phase})
}console.table(report);require('node:assert/strict').ok(report.every(r=>r.phases.length===3&&r.alive>0));
