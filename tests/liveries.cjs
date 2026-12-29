'use strict';
// node tests/liveries.cjs [--sheet] – isolated Canvas regression using the project's browser.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');

async function check(){
  const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1800,height:1820},deviceScaleFactor:1});
    const faults=[];
    page.on('pageerror',e=>faults.push(e.message));
    await page.setContent('<style>*{margin:0}canvas{display:block}</style><canvas id="sheet"></canvas>');
    for(const script of ['campaign','hulls']){
      await page.addScriptTag({path:path.resolve(__dirname,'../flight/'+script+'.js')});
    }
    const metrics=await page.evaluate(async()=>{
      const hulls=AstraHulls, liveries=hulls.liveries;
      const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      const size=138;
      ctx.canvas.width=ctx.canvas.height=size;
      let tests=0, centres=0, distinct=0, comparison=0;
      const distances=[];
      const eq=(a,b)=>a.every((v,i)=>v===b[i]);
      function draw(kind,s,opts){
        ctx.clearRect(0,0,size,size);
        hulls.draw(ctx,kind,size/2,size/2,s,0,.7,opts);
        return ctx.getImageData(0,0,size,size).data;
      }
      for(const s of [43,67])for(let v=0;v<3;v++){
        const data=[],def=draw('pilot',s,{variant:v});
        for(const livery of [0,-1,null,'4',.5,13,Infinity,NaN]){
          if(!eq(def,draw('pilot',s,{variant:v,livery})))throw Error('invalid fallback');
        }
        const hashes=new Set();
        for(let livery=0;livery<13;livery++){
          const pix=draw('pilot',s,{variant:v,livery});
          data.push(pix);tests++;
          let hash=5381;
          for(const c of pix)hash=((hash*33)^c)>>>0;
          hashes.add(hash);
          // The sight lies inside the canopy. Its central four pixels stay identical.
          let centre=true;
          for(let y=68;y<70;y++)for(let x=68;x<70;x++){
            const start=4*(size*y+x);
            for(let i=start;i<start+4;i++)if(def[i]!==pix[i])centre=false;
          }
          if(centre)centres++;
        }
        distinct+=hashes.size;
        const pairs=[];
        for(let i=0;i<13;i++)for(let j=0;j<i;j++){
          let changed=0,total=0;
          for(let a=0;a<data[i].length;a+=4){
            if(data[i][a+3]<150||data[j][a+3]<150)continue;
            total++;
            const diff=Math.max(...[0,1,2].map(k=>Math.abs(data[i][a+k]-data[j][a+k])));
            if(diff>=24)changed++;
          }
          pairs.push([+(changed/total).toFixed(3),i,j]);comparison++;
        }
        distances.push({s,v,closest:pairs.sort((a,b)=>a[0]-b[0])[0]});
      }
      const other=['drone','freighter','station','scout','lancer','gunner','splitter','warden','mine',
        'carrier','weaver','leviathan','citadel','oracle','rock','pod','beacon','scrap','anchor'];
      for(const kind of other){
        const ref=draw(kind,96,{phase:2});
        if(!eq(ref,draw(kind,96,{livery:11,phase:2})))throw Error('unexpected repaint '+kind);
      }
      // Count scratch canvases. Repainting the same variant at different times,
      // damage levels, roll, or with a different original palette must be free of allocations.
      const create=document.createElement;
      let allocated=0;
      document.createElement=function(name,...rest){
        if(name==='canvas')allocated++;
        return create.call(this,name,...rest);
      };
      const render=(id,v,s,i)=>hulls.draw(ctx,'pilot',69,69,s,.01*i,i/60,{
        variant:v,livery:id,bank:Math.sin(i*.1),hit:(i%3)/3,shield:true,palette:i%6,thrust:.5
      });
      let hot,combat,large,preheated;
      try{
        render(10,2,67,1);
        allocated=0;
        for(let i=0;i<360;i++)render(10,2,67,i);
        hot=allocated;allocated=0;
        for(let z=1;z<13;z++)for(let v=0;v<3;v++)render(z,v,67,4);
        combat=allocated;allocated=0;
        for(let z=1;z<13;z++)for(let v=0;v<3;v++)render(z,v,270,1);
        large=allocated;allocated=0;
        render(12,2,270,7);
        if(allocated)throw Error('latest preview was evicted');
        render(1,0,270,1);
        if(!allocated)throw Error('old previews should be evicted');
        allocated=0;
        hulls.prewarm(['pilot'],{livery:7,variant:1});
        await new Promise(ok=>requestAnimationFrame(ok));
        if(!allocated)throw Error('selected livery was not warmed');
        allocated=0;
        render(7,1,67,17);
        preheated=allocated;
      }finally{document.createElement=create;}
      return {tests,centres,distinct,comparison,distances,other:other.length,hot,combat,large,preheated,liveries};
    });
    assert.equal(metrics.liveries.length,13);
    assert.equal(new Set(metrics.liveries.map(t=>t.name)).size,13);
    for(const l of metrics.liveries){
      assert.match(l.name,/^[\p{Script=Han}]{4}$/u);
      assert.match(l.color,/^#[0-9a-f]{6}$/);
      assert.ok(l.desc.length>=16&&l.desc.length<=24);
    }
    const {liveries,...printable}=metrics;
    console.log(browser.version(),JSON.stringify(printable));
    assert.equal(metrics.tests,78);
    assert.equal(metrics.centres,78);
    assert.equal(metrics.distinct,78);
    assert.equal(metrics.hot,0);
    assert.equal(metrics.combat,0);
    assert.equal(metrics.preheated,0);
    assert.equal(metrics.comparison,468);
    assert.ok(metrics.distances.every(d=>d.closest[0]>.3));
    if(process.argv.includes('--sheet')){
      await page.evaluate(paintSheet);
      await page.locator('canvas').screenshot({
        quality:95,type:'jpeg',path:path.resolve(__dirname,'../docs/evidence/10-liveries.jpg')
      });
    }
    assert.deepEqual(faults,[]);
  }finally{await browser.close();}
}
function paintSheet(){
  const cv=document.querySelector('canvas');
  cv.width=1760;cv.height=1476;
  const c=cv.getContext('2d');
  const titles=['原厂',...AstraCampaign.sectors.map(x=>x.name)];
  function bg(x,y,w,h,a,b){
    const grad=c.createLinearGradient(x,y,x+w,y+h);
    grad.addColorStop(0,a);grad.addColorStop(1,b);
    c.fillStyle=grad;c.fillRect(x,y,w,h);
  }
  function label(txt,x,y,size,color,bold=false,align='left',face='Microsoft YaHei'){
    c.fillStyle=color;c.font=(bold?'bold ':'')+size+'px "'+face+'", sans-serif';
    c.textAlign=align;c.fillText(txt,x,y);
  }
  function bar(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function ship(x,y,s,livery,variant,angle=0){
    AstraHulls.draw(c,'pilot',x,y,s,angle,1,{variant,livery,thrust:.46,bank:angle*1.5});
  }
  bg(0,0,1760,1476,'#09182a','#041222');
  label('ASTRA    /    ODYSSEY      10',52,58,19,'#82cfeb',true,'left','Consolas');
  label('奥德赛号  ·  星区涂装',52,118,42,'#f4faff',true);
  label('每格大图展示星区涂装。右侧依次为双轨速射、日冕光矛和星簇飞弹。',54,164,19,'#9bb9c8');
  label('00    原厂象牙',1128,84,22,'#ecf7ff',true);
  label('原型对照',1128,117,17,'#8ba9bf');
  for(let i=0;i<3;i++)ship(1340+i*134,89,113,0,i);
  for(let j=1;j<13;j++){
    const skin=AstraHulls.liveries[j];
    const x=49+((j-1)%3)*559, y=208+Math.floor((j-1)/3)*305;
    const h=285,w=542;
    bg(x,y,w,h,'#122639','#081522');
    bar(x,y,4,h,skin.color);
    bar(x+272,y+20,1,245,'#244257');
    for(let d=0;d<4;d++)bar(x+22+d*5,y+262,3,3,skin.color);
    label(String(j).padStart(2,'0')+'  /  '+titles[j],x+300,y+38,16,'#9cb6c8');
    label(skin.name,x+298,y+76,27,'#f4f9ff',true);
    bar(x+480,y+56,34,19,skin.color);
    ship(x+139,y+121,214,j,(j-1)%3);
    for(let i=0;i<3;i++)ship(x+326+i*82,y+135,67,j,i);
    for(let i=0;i<3;i++)ship(x+326+i*82,y+226,43,j,i,(i-1)*.18);
  }
  label('01–12    /    星区序列',52,1452,15,'#7495aa');
  label('大图 214 px     ·     上排 67 px     ·     下排 43 px',1706,1452,17,'#a2bed0',false,'right');
}

check().catch(e=>{console.error(e);process.exitCode=1});
