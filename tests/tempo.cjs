'use strict';
for(const m of ['campaign','core','weapons','foes','weather','objectives'])require('../flight/'+m+'.js');
const {Flight}=AstraCore;
function fly({id,variant=0,difficulty='normal',skills=false,mobile=false,move=true,assist=false,power='balanced',limit=300,first=false,tech,build=['fire','rate','echo','wing','relay','cell','arc','scope','shatter','armor','repair']}){
const g=new Flight({id,variant,difficulty,assist,tech});g.p.power=power;let zero=0,gap=0,peak=0,last=0,avg=0;
for(let i=0;i<limit*60;i++){
if(g.flight==='upgrade')g.choose(build.find(k=>g.offer.includes(k))||g.offer[0]);
if(g.flight==='transit'){if(first)break;g.jump()}
if(['defeat','victory'].includes(g.flight))break;
if(skills&&i%12===0){for(const k of ['scan','drone','shield','pulse'])if(!g.p.cool[k]&&g.p.energy>=AstraCore.skills[k].cost&&(k!=='shield'||g.ordnance.length>0||g.threats.length)&&(k!=='pulse'||g.enemies.some(e=>AstraCore.distance(e,g.p)<260)))g.cast(k)}
const input=move?{x:Math.cos(g.t*1.62)*.62,y:-Math.sin(g.t*1.21)*.5}:{};
g.tick(1/60,input);
if(g.flight==='battle'&&!g.enemies.length&&!g.objective)gap=Math.max(gap,zero+=1/60);else zero=0;
peak=Math.max(peak,g.ordnance.length);
}
return {id,gun:variant,flight:g.flight,t:+g.t.toFixed(1),ix:g.index,move:+g.stats.firstMove?.toFixed(2)||'-',kill:+g.stats.firstKill?.toFixed(2)||'-',xp:+g.stats.firstLevel?.toFixed(2)||'-',threat:+g.stats.firstThreat?.toFixed(2)||'-',elite:+g.stats.firstElite?.toFixed(2)||'-',hurt:g.stats.hurt,peak:g.stats.peak,shots:peak,gap:+gap.toFixed(2),lv:g.level,reason:g.reason}}
if(require.main===module){
  console.table([fly({id:0}),fly({id:0,move:false}),fly({id:0,variant:1,skills:true,move:false,power:'combat',assist:true}),...[1,2,5,14,23,48,67,71].flatMap(id=>[0,1,2].map(variant=>fly({id,variant,skills:true,move:false,assist:true,power:'combat',limit:450})))])
}
module.exports=fly;
