/* YiQi • orbital navigation. The camera is view state, never part of a flight save. */
(() => {
  'use strict';
  const {sectors,missions,rules}=YiQiCampaign,{clamp}=YiQiCore,S=YiQiSave,U=YiQiUI;
  const pad=n=>String(n).padStart(2,'0'),tau=Math.PI*2;
  const worlds=new Image();
  const shapes={1:0,2:1,3:2,8:3};
  const colors=['#62caff','#ff7435','#cd9aff','#59f6f4','#f09672','#b7eaff','#b9ffb1','#ffac71','#ffc883','#946aff','#ffb136','#75f2ff'];
  const wide=[[.105,.64,1.24],[.268,.805,.63],[.448,.65,.97],[.635,.795,.84],[.836,.686,.65],[.928,.327,.51],[.727,.39,1.08],[.528,.315,.78],[.321,.396,.7],[.12,.208,.69],[.349,.071,.62],[.626,.057,.75]];
  const tall=[[.18,.842,1.12],[.495,.89,.7],[.823,.736,.8],[.55,.63,.78],[.174,.557,.75],[.19,.32,.8],[.53,.39,.9],[.83,.53,.68],[.837,.287,.74],[.52,.145,.62],[.24,.08,.72],[.82,.06,.64]];
  const glyph={hunt:'attack',escort:'shield',salvage:'field',survey:'scan',defense:'classic',intercept:'lock',mines:'pulse',capture:'map',rescue:'pilot',convoy:'dash',siege:'drone',boss:'warning'};
  const btn=(act,label,id='',cls='',extra='')=>'<button type="button" data-do="'+act+'" data-id="'+id+'" class="'+cls+'" '+extra+'>'+label+'</button>';
  const icon=k=>U.icon(k);
  let cleanup;
  function close(){cleanup?.();cleanup=null}
  function open(pick){
    const {sector,practice,voyage,local}=pick,sec=sectors[sector],key=practice?true:voyage?'voyage':false;
    const saved=S.summary(key),slot=saved&&!!missions[saved.id].voyage===voyage?saved:null;
    const unlocked=S.unlocked(),records=S.data.records;
    const all=missions.filter(m=>!!m.voyage===voyage),group=s=>all.filter(m=>m.sector===s),list=group(sector);
    const locked=m=>!practice&&!voyage&&m.id>unlocked;
    const selected=list.find(m=>m.id===pick.id)||list.find(m=>m.id===slot?.id)||list.find(m=>m.id===unlocked)||list[0];
    const title=voyage?(practice?'支线演练':'自由航程'):practice?'自由演练':'战役星图';
    const alt=practice?(voyage?'simMap':'simVoyages'):voyage?'map':'voyages';
    const state=m=>locked(m)?'locked':slot?.id===m.id?'current':records[m.id]?'done':'open';
    const nodes=(local?list:sectors).map((n,i)=>{
      const mark=local?state(n):missions[slot?.id]?.sector===i?'current':group(i).every(m=>records[m.id])?'done':locked(group(i)[0])?'locked':'open';
      const name=local?n.title:n.name,active=local?n.id===selected.id:i===sector;
      const rank=local?records[n.id]?.stars:0;
      const txt=local?'<i class="beacon">'+icon(voyage?'map':glyph[n.rule])+'</i>':'';
      const flag=mark==='current'?icon('launch'):!local&&mark==='done'?icon('check'):'';
      const tag='<span class="chart-label"><em>'+pad(i+1)+'</em>'+name+flag+(rank?'<sup>'+'★'.repeat(rank)+'</sup>':'')+'</span>';
      return btn(local?'select':'sector',txt+tag,n.id,'orbit-pin '+mark+(active?' active':''),'aria-label="'+name+(mark==='locked'?' · 未开放':mark==='current'?' · 可续飞':mark==='done'?' · 已完成':'')+'"'+(local&&mark==='locked'?' aria-disabled="true"':''));
    }).join('');
    const resumeName=slot?'续飞 · '+missions[slot.id].title+' · 第 '+(slot.index+1)+' 段':'';
    const resume=slot?btn('resume',icon('launch')+'续飞<span> · '+missions[slot.id].title+'</span>',practice?1:voyage?'voyage':0,'nav-resume','aria-label="'+resumeName+'" title="'+resumeName+'"'):'';
    const total=all.filter(m=>records[m.id]).length;
    const context=local?btn('galaxy',icon('map')+'全星图','','chart-back'):'';
    const sectorsNav=local?btn('sector','‹',(sector+11)%12,'turn prev','aria-label="上一星区"')+btn('sector','›',(sector+1)%12,'turn next','aria-label="下一星区"'):'';
    U.dialog('<div class="starfield"><div class="cloud"></div><canvas class="cosmos" aria-hidden="true"></canvas><canvas class="flares" aria-hidden="true"></canvas><div class="pins '+(local?'missions':'sectors')+'">'+nodes+'</div></div>'+
      '<header class="ast-nav"><div class="ast-title"><small>'+(practice?'SIMULATOR':voyage?'VOYAGES':'CAMPAIGN')+'　/　'+pad(total)+' · '+all.length+'</small><h2>'+title+'</h2></div>'+context+
      '<div class="ast-tabs">'+btn(alt,icon('map')+(voyage?'主线':'支线'))+btn(practice?'map':'sim',icon('sim')+(practice?'战役':'演练'))+btn('back',icon('x'),'','ast-close','aria-label="返回"')+'</div></header>'+
      '<div class="lens"><button aria-label="放大" data-zoom="in">+</button><button aria-label="复位视角" data-zoom="reset">'+icon('lock')+'</button><button aria-label="缩小" data-zoom="out">−</button><output></output></div>'+sectorsNav+
      '<footer class="readout"><div class="ast-sector"><small></small><strong></strong></div><div class="ast-note"></div><div class="ast-actions">'+resume+'<div class="ast-action"></div></div></footer>'+
      '<div class="ast-guide">'+(local?'点选航标查看任务':'点选星球查看航线')+'　·　拖动平移　/　滚轮或双指缩放</div>','astro');
    const panel=U.$('panel'),q=s=>panel.querySelector(s),field=q('.starfield'),cloud=q('.cloud');
    const pins=Array.from(field.querySelectorAll('.orbit-pin')),cv=q('.cosmos'),fx=q('.flares'),c=cv.getContext('2d'),f=fx.getContext('2d');
    // Screen compositing against the live nebula removes the black matte even offline.
    const sprites=new Map();
    for(const id of Object.keys(shapes).map(Number)){
      if(local&&sector!==id)continue;
      const el=document.createElement('div'),tile=shapes[id];
      el.className='anomaly shape-'+tile;el.style.backgroundPosition=(tile%2*100)+'% '+(Math.floor(tile/2)*100)+'%';
      fx.before(el);sprites.set(id,el);
    }
    const reduced=S.data.settings.reduced||matchMedia('(prefers-reduced-motion:reduce)').matches;
    let hover=-1,w,h,z=1,dx=0,dy=0,ref,positions=[],radius,frame,raf,dirty=true,prev=0;
    function report(i){
      const s=local?sec:sectors[i],items=group(s.id),m=local?list[i]:items.find(n=>n.id===slot?.id)||items.find(n=>n.id===unlocked)||items[0];
      const count=items.filter(n=>records[n.id]).length;
      q('.ast-sector small').textContent=local?'SECTOR '+pad(s.id+1)+'　/　'+s.name:pad(s.id+1)+'　/　'+s.en;
      q('.ast-sector strong').textContent=local?m.title:s.name;
      q('.ast-note').textContent=local?(voyage?m.brief:rules[m.rule].name+' · '+m.stages.length+' 航段　'+rules[m.rule].tip):s.story;
      q('.ast-action').innerHTML=local?(locked(m)?'<span class="ast-locked">'+icon('lock')+'前序任务未完成</span>':btn('select',icon('launch')+'任务简报',m.id,'ast-go')):btn('sector','进入星区　'+count+'/'+items.length+icon('arrow'),i,'ast-go');
    }
    const initial=local?list.indexOf(selected):sector;
    report(initial);
    function inspect(i){
      if(hover===i)return;
      hover=i;report(i<0?initial:i);if(reduced)draw();
      pins.forEach((p,j)=>p.classList.toggle('sighted',i===j));
    }
    // Below this scale the first planet can cover the fifth label on compact phones.
    function minZoom(){return w<550||h<500?.92:w<950||h<650?.84:.74}
    let pendingDraw=0;
    function size(){
      if(w===field.clientWidth&&h===field.clientHeight)return;
      w=field.clientWidth;h=field.clientHeight;if(!w||!h)return;
      const ratio=Math.min(devicePixelRatio||1,S.data.settings.density==='low'?1:1.8);
      for(const layer of [cv,fx]){
        layer.width=Math.round(w*ratio);layer.height=Math.round(h*ratio);layer.getContext('2d').setTransform(ratio,0,0,ratio,0,0);
      }
      const area=q('.ast-nav').getBoundingClientRect(),bottom=q('.readout').offsetHeight;
      const top=area.height+6,room=Math.max(90,h-top-bottom-(h>500?(w<=700?60:40):10)),vw=w-(w>700?72:16);
      const vertical=vw<room*1.14;
      const x0=w>700?15:8,y0=top;
      ref={x:local?w*.5:x0+vw*.5,y:y0+room*.47};
      radius=local?Math.min(room*.235,vw*.226):Math.min(102,vertical?Math.min(room*.086,vw*.114):Math.min(room*.102,vw*.066));
      if(local){
        const rx=Math.min(vw*(vertical?.32:.338),room*.94),ry=room*(h<500?.31:.335);
        positions=list.map((m,i)=>{
          const a=(i+(vertical&&list.length===6?0:.5))*tau/list.length+Math.PI;
          const x=Math.cos(a)*rx;
          // Separate adjacent long mission names on narrow portrait displays.
          const offset=vertical&&w<450?Math.sign(x)*Math.max(0,62-Math.abs(x)):0;
          return {x:ref.x+x+offset,y:ref.y+Math.sin(a)*ry,r:clamp(radius*.21,16,32)}
        });
      }else positions=(vertical?tall:wide).map(([x,y,k])=>({x:x0+x*vw,y:y0+radius*.42+y*(room-radius*.98-12),r:k*radius}));
      if(pick.camera){z=Math.max(minZoom(),pick.camera.z);dx=pick.camera.x*w;dy=pick.camera.y*h}
      update(true);
    }
    function update(force=false){
      dx=clamp(dx,-w*(z*.5-.13),w*(z*.5-.13));dy=clamp(dy,-h*(z*.5-.18),h*(z*.5-.18));
      const old=pick.camera;
      if(!force&&old&&z===old.z&&Math.abs(dx-old.x*w)<.001&&Math.abs(dy-old.y*h)<.001)return;
      pick.camera={x:dx/w,y:dy/h,z};
      if(force){cancelAnimationFrame(pendingDraw);paintView()}
      else if(!pendingDraw)pendingDraw=requestAnimationFrame(paintView);
    }
    function paintView(){
      pendingDraw=0;
      frame=positions.map(({x,y,r})=>({x:ref.x+dx+(x-ref.x)*z,y:ref.y+dy+(y-ref.y)*z,r:local?r*Math.min(1.32,z):r*z}));
      cloud.style.transform='translate('+dx*.055+'px,'+dy*.055+'px) scale('+(1+z*.12)+')';
      q('.lens output').textContent=Math.round(100*z)+'%';
      frame.forEach(({x,y,r},i)=>{
        const el=pins[i],d=Math.max(h<500?32:40,2*r);
        el.style.cssText='left:'+x+'px;top:'+y+'px;--diameter:'+d+'px;--shift:'+(clamp(x,68,w-68)-x)+'px';
        el.hidden=x+d/2<0||x-d/2>w||y+d/2<0||y-d/2>h;
      });
      dirty=true;draw();
    }

    // Keep the high-resolution planets on a cached layer. Only the beacons,
    // navigation pulses and orbiting moons need painting while the camera rests.
    const routes=[],moons=[];
    function glow(ctx,x,y,r,color){
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    function arc(ctx,x,y,rx,ry,rotation,color,width=1,start=0,end=tau){
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.ellipse(x,y,rx,ry,rotation,start,end);ctx.stroke();
    }
    function planet(ctx,i,x,y,r){
      const d=worlds.complete?worlds.naturalWidth/4:0;
      ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.clip();
      if(d){
        const a=d*.452;
        ctx.drawImage(worlds,(i%4+.5)*d-a,(Math.floor(i/4)+.5)*d-a,2*a,2*a,x-r,y-r,2*r,2*r);
      }else{
        ctx.fillStyle='#081626';ctx.fill();glow(ctx,x-r*.65,y-r*.58,1.5*r,colors[i]);
      }
      ctx.restore();arc(ctx,x,y,r,r,0,colors[i]+'70',.9,2.76,5.2);
    }
    function body(i,x,y,r){
      const tint=colors[i],shape=shapes[i];
      if(shape==null&&(x<-6*r||x>w+3*r||y<-3*r||y>h+4*r))return;
      glow(c,x,y,r*1.85,tint+(i===10?'be':'69'));
      if(shape!=null){
        const el=sprites.get(i),tail=shape===0;
        const width=r*(tail?(local?3.1:w<h?3.85:4.8):shape===3?2.62:3.05),height=width*2/3;
        el.style.width=width+'px';el.style.height=height+'px';
        el.style.left=(x-width*(tail?(local?.425:.235):.5))+'px';
        el.style.top=(y-height*(tail?(local?.57:.66):.5))+'px';return;
      }
      const rings=(a,b)=>{
        for(const [k,weight,alpha] of [[1.39,.115,'65'],[1.54,.035,'aa'],[1.62,.017,'91'],[1.7,.01,'85']])
          arc(c,x,y,k*r,k*r*.235,-.33,tint+alpha,Math.max(.65,r*weight),a,b);
      };
      if(i===7)rings(Math.PI,tau);
      planet(c,i,x,y,r);
      if(i===7)rings(0,Math.PI);
      if(i===10)glow(c,x-r*.6,y-r*.56,r*1.7,'#ffab4440');
      if(i===0||i===6||i===11){
        const tilt=i===6?.33:-.28;
        arc(c,x,y,r*1.58,r*1.15,tilt,'#b7e5ff4c');
        moons.push({i,x,y,r,tilt});
      }
    }
    function path(a,b,i){
      const vx=b.x-a.x,vy=b.y-a.y,k=(i%2?-.12:.14)*(local?.75:1);
      const cx=(a.x+b.x)/2+vy*k,cy=(a.y+b.y)/2-vx*k;
      const active=!pins[i].classList.contains('locked'),color=active?'#67f4ff':'#8ecfff';
      c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(cx,cy,b.x,b.y);
      c.strokeStyle=color+'20';c.lineWidth=active?6:3;c.stroke();
      c.strokeStyle=color+(active?'cc':'97');c.lineWidth=active?1.45:1;
      if(!active)c.setLineDash([4,6]);c.stroke();c.setLineDash([]);
      routes.push({a,b,cx,cy,active});
    }
    function chart(){
      c.clearRect(0,0,w,h);routes.length=moons.length=0;
      const x=ref.x+dx,y=ref.y+dy;
      const g=Math.max(54,Math.min(w,h)*.13)*z;
      c.fillStyle='#8ddffe57';
      for(let u=x%g;u<w;u+=g)for(let v=y%g;v<h;v+=g){c.fillRect(u-2,v,5,1);c.fillRect(u,v-2,1,5)}
      for(const m of [1.45,2.5,3,4.95,5.06,7,9])arc(c,x,y,m*g,m*g*.63,-.11,'#8accfe21');
      if(local)body(sector,x,y,radius*z);
      frame.forEach((p,i)=>{if(i)path(frame[i-1],p,i)});
      if(!local)frame.forEach(({x,y,r},i)=>body(i,x,y,r));
      dirty=false;
    }
    function draw(now=performance.now()){
      if(!frame)return;
      if(dirty)chart();
      const t=reduced?0:now*.001;
      f.clearRect(0,0,w,h);
      moons.forEach(({i,x,y,r,tilt})=>{
        const a=t*.21+i*2-1,ox=1.58*r*Math.cos(a),oy=1.15*r*Math.sin(a);
        planet(f,i===6?4:5,x+ox*Math.cos(tilt)-oy*Math.sin(tilt),y+ox*Math.sin(tilt)+oy*Math.cos(tilt),Math.max(3,r*.165));
      });
      routes.forEach(({a,b,cx,cy,active},i)=>{
        const u=.3+((t*(active?.19:.11)+.54*i+.2)%1)*.4,v=1-u;
        const x=v*v*a.x+2*u*v*cx+u*u*b.x,y=v*v*a.y+2*u*v*cy+u*u*b.y;
        if(!local&&Math.min(Math.hypot(x-a.x,y-a.y)-a.r,Math.hypot(x-b.x,y-b.y)-b.r)<4)return;
        const alpha=Math.sin((u-.3)*Math.PI/.4);
        f.globalAlpha=alpha*(active?1:.63);glow(f,x,y,active?13:6,'#39dfff');
        f.fillStyle='white';f.fillRect(x-1,y-1,2,2);f.globalAlpha=1;
      });
      for(const i of new Set([initial,hover])){
        if(i<0)continue;
        const {x,y,r}=frame[i],rr=Math.max(r+6,22),color=i===initial?'#ffc175':'#b7faff';
        arc(f,x,y,rr,rr,0,color+'88');
        for(let k=0;k<4;k++){
          const a=k*tau/4+t*.17;
          arc(f,x,y,rr+3,rr+3,0,color,2.6,a-.19,a+.19);
        }
      }
    }
    function tick(now){
      if(!pendingDraw&&(now-prev>33||dirty)){draw(now);prev=now}
      raf=requestAnimationFrame(tick);
    }
    const fingers=new Map(),events=new AbortController();
    const on=(target,type,fn,opts)=>target.addEventListener(type,fn,{...opts,signal:events.signal});
    let moved=false;
    const reset=()=>{inspect(-1);dx=dy=0;z=1;update()};
    function zoom(scale,x=ref.x,y=ref.y,panX=0,panY=0){
      const next=clamp(z*scale,minZoom(),3.6);
      if(next===z&&!panX&&!panY)return;
      dx+=(x-ref.x-dx)*(1-next/z)+panX;dy+=(y-ref.y-dy)*(1-next/z)+panY;
      z=next;update();
    }
    function point(e){
      const b=field.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};
    }
    function pair(){
      const [a,b]=fingers.values();
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(8,Math.hypot(a.x-b.x,a.y-b.y))};
    }
    on(field,'pointerdown',e=>{
      if(e.button!==0||fingers.size>=2)return;
      moved=!!fingers.size;fingers.set(e.pointerId,point(e));
      (e.target.closest('button')||field).setPointerCapture(e.pointerId);
    });
    on(field,'pointermove',e=>{
      const a=fingers.get(e.pointerId);if(!a)return;
      const b=point(e);
      if(!moved&&Math.hypot(b.x-a.x,b.y-a.y)<6)return;
      moved=true;field.classList.add('moving');
      if(fingers.size===2){
        const before=pair();fingers.set(e.pointerId,b);const after=pair();
        zoom(after.d/before.d,before.x,before.y,after.x-before.x,after.y-before.y);
      }else{
        fingers.set(e.pointerId,b);dx+=b.x-a.x;dy+=b.y-a.y;update();
      }
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])on(field,type,e=>{
      fingers.delete(e.pointerId);if(!fingers.size)field.classList.remove('moving');
    });
    on(field,'click',e=>{
      const pin=e.target.closest('.orbit-pin');
      if(moved&&e.detail){e.stopPropagation();e.preventDefault();return}
      if(!pin)inspect(-1);
      if(pin?.getAttribute('aria-disabled')==='true'){inspect(pins.indexOf(pin));e.stopPropagation()}
    },{capture:true});
    on(field,'wheel',e=>{
      e.preventDefault();const p=point(e);
      zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-180,180)*.0018),p.x,p.y);
    },{passive:false});
    on(q('.lens'),'click',e=>{
      const op=e.target.closest('button')?.dataset.zoom;
      if(op==='reset')reset();else if(op)zoom(op==='in'?1.28:1/1.28);
    });
    on(panel,'keydown',e=>{
      if(e.ctrlKey||e.metaKey||e.altKey)return;
      const step={ArrowLeft:[68,0],ArrowRight:[-68,0],ArrowUp:[0,68],ArrowDown:[0,-68]}[e.key];
      if(step){dx+=step[0];dy+=step[1];update()}
      else if(e.key==='+'||e.key==='=')zoom(1.2);
      else if(e.key==='-')zoom(1/1.2);
      else if(e.key==='0')reset();else return;
      e.preventDefault();e.stopPropagation();
    });
    pins.forEach((pin,i)=>{
      on(pin,'pointermove',e=>{if(e.pointerType==='mouse'&&!fingers.size)inspect(i)});
      on(pin,'pointerleave',e=>{if(e.pointerType==='mouse'&&hover===i)inspect(-1)});
      on(pin,'focus',()=>{if(pin.matches(':focus-visible'))inspect(i)});
    });
    const refresh=()=>{dirty=true;draw()};
    on(worlds,'load',refresh);
    if(!worlds.src)worlds.src='assets/worlds.webp';
    const observer=new ResizeObserver(size);observer.observe(field);
    size();if(!reduced)raf=requestAnimationFrame(tick);
    cleanup=()=>{events.abort();observer.disconnect();cancelAnimationFrame(pendingDraw);cancelAnimationFrame(raf)};
  }
  globalThis.YiQiAtlas={open,close};
})();
