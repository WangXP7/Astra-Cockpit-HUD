'use strict';
const fly=require('./tempo.cjs');
const routes={
  assault:['fire','rate','echo','scope','shatter','critical','arc','sail','repair'],
  wing:['wing','relay','cell','fire','scope','shatter','wall','rate','repair'],
  guard:['wall','armor','repair','cell','sail','blink','ghost','arc','shatter'],
  control:['arc','shatter','scope','echo','cell','wing','armor','blink','rate']
};
const tests=[4,5,13,20,29,35,41,49,58,64,68,71];
for(const [build,seq] of Object.entries(routes))for(const variant of [0,1,2]){
  const samples=tests.map(id=>fly({id,variant,build:seq,move:false,assist:true,skills:true,power:'combat',limit:480}));
  const win=samples.filter(s=>s.flight==='victory');
  const average=k=>Math.round(win.reduce((sum,s)=>sum+s[k],0)/win.length*10)/10;
  console.log(build,variant,win.length,average('t'),average('hurt'),average('peak'),average('shots'));
}
