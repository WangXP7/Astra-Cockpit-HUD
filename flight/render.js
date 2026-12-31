/* Cockpit exterior and flight instruments. Logical playfield 1200 x 720. */
(() => {
  'use strict';
  const {clamp}=YiQiCore,H=YiQiHulls,arc=Math.PI*2;
  const palettes=[
    ['#85ddff','#1c4964','deep-space'],['#ffbb7a','#58200f','ember'],['#c7a8fc','#492a68','rift'],
    ['#ff9d83','#622d3a','rift'],['#bee5ce','#154d59','deep-space'],['#90ecff','#164161','ice']
  ];
  const cache=new Map();
  function fieldImage(name){
    if(!cache.has(name)){const i=new Image();i.src='assets/'+name+'.png';cache.set(name,i)}
    return cache.get(name)
  }
  function rnd(n){return Math.abs(Math.sin(n*478.938)*7242.432)%1}
  const stars=Array.from({length:195},(_,i)=>({x:rnd(i+9)*1200,y:rnd(i+1542)*726,z:rnd(i+3662),a:rnd(i+751)}));
  const textures=new Map();
  function glow(c,x,y,r,color){
    if(!textures.has(color)){
      const cv=document.createElement('canvas');cv.width=cv.height=88;const q=cv.getContext('2d');
      const g=q.createRadialGradient(44,44,0,44,44,44);g.addColorStop(0,color+'cc');g.addColorStop(.25,color+'66');g.addColorStop(1,color+'00');q.fillStyle=g;q.fillRect(0,0,88,88);textures.set(color,cv)
    }
    c.drawImage(textures.get(color),x-r,y-r,r*2,r*2)
  }
  function circle(c,x,y,r,color='',stroke='',w=1){
    c.beginPath();c.arc(x,y,Math.max(.05,r),0,arc);
    if(color){c.fillStyle=color;c.fill()}
    if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}
  }
  function path(c,pts,color,w=1){
    c.beginPath();c.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);
    c.strokeStyle=color;c.lineWidth=w;c.stroke()
  }
  function stroke(c,x,y,u,v,color,width){
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  function arcStroke(c,x,y,r,a,b,color,w){
    c.beginPath();c.arc(x,y,Math.max(.05,r),a,b);c.strokeStyle=color;c.lineWidth=w;c.stroke()
  }
  function flameTile(color,index){
    const id='flame-'+color+'-'+index;
    if(textures.has(id))return textures.get(id);
    const cv=document.createElement('canvas');cv.width=cv.height=80;const c=cv.getContext('2d');
    // The pockets of hot gas are baked once. Each blast reuses the same textures at different angles.
    for(let n=0;n<17;n++){
      const seed=index*38+n,a=rnd(seed+555)*arc,r=8+rnd(seed+47)*21;
      const x=40+Math.cos(a)*r,y=40+Math.sin(a)*r,radius=7+rnd(seed+195)*13;
      const g=c.createRadialGradient(x,y,0,x,y,radius);
      g.addColorStop(0,n%3?'#fff2beaa':'#ffcb83c9');g.addColorStop(.31,color+'bc');g.addColorStop(.65,'#932c2070');g.addColorStop(1,'#180d2000');
      c.fillStyle=g;c.fillRect(x-radius,y-radius,radius*2,radius*2)
    }
    textures.set(id,cv);return cv
  }
  const alpha=n=>Math.round(clamp(n,0,1)*255).toString(16).padStart(2,'0');
  function corners(c,x,y,r,color,spin=0){
    c.save();c.translate(x,y);c.rotate(spin);
    for(let i=0;i<4;i++){c.rotate(Math.PI/2);path(c,[[-r,-r*.53],[-r,-r],[-r*.53,-r]],color,2.2)}
    c.restore()
  }
  class Display{
    constructor(canvas,radar,getSettings){
      this.el=canvas;this.canopy=canvas.closest('#bridge');
      this.c=canvas.getContext('2d',{alpha:!!this.canopy});
      this.r=radar.getContext('2d');this.prefs=getSettings;this.particles=[];this.fx=[];this.trails=[];
      this.portrait=false;this.shake=0;this.slow=false;this.serial=0;this.shotsSeen=-1;this.trailClock=0;
      this.missilePaths=new WeakMap();
      this.resize();
    }
    reset(){this.fx.length=this.trails.length=this.particles.length=0;this.shake=0;this.shotsSeen=-1;this.trailClock=0;this.locked=0;this.focus=null}
    resize(){
      const b=this.el.getBoundingClientRect();if(!b.width||!b.height)return;
      this.portrait=b.width/b.height<.95;
      const pref=this.prefs().density;
      const ratio=pref==='low'?1:pref==='high'?Math.min(devicePixelRatio,2):Math.min(devicePixelRatio,1.5);
      const width=this.portrait?720:1200,height=this.portrait?1200:720;
      this.scale=Math.min(b.width/width,b.height/height);this.small=this.scale<.73;
      const compact=pref==='low'||(pref==='auto'&&this.slow);
      const res=Math.min(compact?1:1.65,Math.max(.55,this.scale*ratio*(compact?.78:1)));
      this.radarOn=this.r.canvas.offsetWidth>0||document.getElementById('sideRadar')?.offsetWidth>0;
      this.el.width=Math.round(b.width*res/this.scale);this.el.height=Math.round(b.height*res/this.scale);
      this.res=res;this.offX=(b.width-width*this.scale)/2;this.offY=(b.height-height*this.scale)/2;
      this.c.setTransform(res,0,0,res,this.offX*res/this.scale,this.offY*res/this.scale);
      if(this.portrait){this.c.translate(720,0);this.c.rotate(Math.PI/2)}
    }
    point(clientX,clientY){
      const b=this.el.getBoundingClientRect(),x=(clientX-b.left-this.offX)/this.scale,y=(clientY-b.top-this.offY)/this.scale;
      return this.portrait?{x:y,y:720-x}:{x,y}
    }
    text(text,x,y,color='#e2f6f9',size=14){
      const c=this.c;c.save();c.translate(x,y);if(this.portrait)c.rotate(-Math.PI/2);
      c.textAlign='center';c.font='600 '+Math.max(size,this.small?20:size)+'px "Bahnschrift","Microsoft YaHei",sans-serif';
      c.lineWidth=4;c.strokeStyle='#041220d4';c.strokeText(text,0,0);c.fillStyle=color;c.fillText(text,0,0);c.restore()
    }
    event(e){
      const prefs=this.prefs();
      if(e.type==='stage'){this.reset();return}
      if(!Number.isFinite(e.x)||!Number.isFinite(e.y))return;
      const d={hit:.23,heal:.72,ring:.57,boom:e.radius>65?.93:.62,warning:.9,scan:.88,beam:.24,chain:.21,dash:.37,hurt:.46,muzzle:.13}[e.type];if(!d)return;
      if(!prefs.reduced){
        const kick=e.type==='hurt'?e.hull?5:2.5:e.type==='boom'?clamp((e.radius-27)*.06,0,7):e.type==='dash'?3:0;
        this.shake=Math.max(this.shake,kick)
      }
      const f={...e,time:d,life:d,radius:e.radius||21,color:e.color||'#ff835a',seed:++this.serial};
      if(this.fx.length<100||e.type==='hurt')this.fx.push(f);
      if((e.type==='hit'||e.type==='boom'||e.type==='heal')&&!prefs.reduced){
        const compact=prefs.density==='low'||this.slow;
        const count=e.type==='boom'?(e.radius>50?compact?16:60:compact?8:22):compact?2:5;
        const cap=compact?44:245;
        for(let i=0;i<count&&this.particles.length<cap;i++){
          const n=f.seed*77+i,t=rnd(n+351)*arc,chip=e.type==='boom'&&i%4===0;
          const v=chip?50+rnd(n+743)*140:95+rnd(n+743)*Math.min(395,f.radius*7+105);
          const dur=chip?.51+rnd(n+992)*.54:.14+rnd(n+992)*(e.type==='hit'?.17:.49);
          this.particles.push({x:e.x,y:e.y,vx:Math.cos(t)*v,vy:Math.sin(t)*v,life:dur,max:dur,color:i%3===0?'#ffebb7':f.color,chip,size:2+rnd(n+181)*Math.min(12,f.radius/6),spin:rnd(n+743)*11-5.5,a:t});
        }
      }
    }
    horizon(c,g,t,p,dark,img,compact){
      c.fillStyle='#030912';c.fillRect(-600,-600,2400,2000);
      if(img.naturalWidth){
        c.save();c.globalAlpha=g.stage.hazard==='fog'?.58:.57;
        if(g.mission.sector>3&&g.mission.sector%2){c.translate(1200,0);c.scale(-1,1)}
        const dx=10*Math.sin(t*.1)+p.x*.025,dy=t%9000;
        c.drawImage(img,-157+dx,-68+Math.cos(dy*.065)*21+p.y*.025,1440,843);
        c.restore()
      }
      c.fillStyle=dark+'2a';c.fillRect(0,0,1200,720);
      YiQiSky.layer(c,g,this.prefs(),this.small,compact);
      if(!this.edge){
        const shade=c.createRadialGradient(600,360,90,600,360,745);
        shade.addColorStop(0,'#01081625');shade.addColorStop(.7,'#00071317');shade.addColorStop(1,'#01020b80');
        this.edge=shade
      }
      c.fillStyle=this.edge;c.fillRect(0,0,1200,720);
      for(let i=0;i<=10;i++){
        const x=i*120;
        path(c,[[x,2],[x,i%5?10:17]],'#a5eaff55',1.5);path(c,[[x,718],[x,708]],'#a5eaff44',1.5);
      }
    }
    space(g){
      const c=this.c,p=g.p,t=this.prefs().reduced?0:g.t;
      const [tint,dark,name]=palettes[g.sector.palette||0];
      const sparse=this.prefs().density==='low'||this.slow;
      // The entire visor shares the same orbital backdrop, including the space behind the controls.
      if(this.canopy){
        const scene=g.sector.id===0?'dock':name;
        if(this.canopy.dataset.scene!==scene)this.canopy.dataset.scene=scene;
        c.clearRect(-40,-40,1280,800);
        if(g.sector.id!==0){
          c.save();c.globalAlpha=.7;
          YiQiSky.layer(c,g,this.prefs(),this.small,sparse);c.restore();
        }
      }else if(sparse){
        const img=fieldImage(name);
        // Compose the planet, orbital structures and shading only once in economy mode.
        const key=g.sector.id+'-'+g.stage.hazard+'-'+img.naturalWidth+'-'+this.res;
        if(key!==this.plateKey){
          const plane=this.plane??=document.createElement('canvas');
          plane.width=Math.ceil(1224*this.res);plane.height=Math.ceil(744*this.res);
          const ctx=plane.getContext('2d',{alpha:false});
          ctx.scale(this.res,this.res);ctx.translate(12,12);
          this.horizon(ctx,g,t,p,dark,img,true);this.plateKey=key
        }
        c.drawImage(this.plane,-12,-12,this.plane.width/this.res,this.plane.height/this.res)
      }else this.horizon(c,g,t,p,dark,fieldImage(name),false);
      if(g.stage.hazard==='fog'&&!g.scanLeft){
        c.save();c.globalAlpha=.35;
        for(let k=0;k<(sparse?3:5);k++)glow(c,(k*397+22*t)%1490-120,225+Math.sin(k*2+t*.3)*223,453,'#8761bc');
        c.restore()
      }
      for(let i=0;i<stars.length;i+=sparse?4:1){
        const s=stars[i],x=(s.x+1210-p.x*.012*s.z)%1200,y=(s.y+t*(10+s.z*s.z*68))%726;
        c.fillStyle=s.a>.83?tint+'ad':'#d5f2ff77';c.fillRect(x,y,.6+s.z*1.4,.8+s.z*s.z*2.3)
      }
      for(const a of g.hazards){
        if(a.type==='rock'){
          const edge=a.vx>0?43:1157;
          if(a.x<12||a.x>1188){
            const dir=a.vx>0?1:-1;
            path(c,[[edge-dir*16,a.y-12],[edge,a.y],[edge-dir*16,a.y+12]],'#ffc087',4)
          }
          H.draw(c,'rock',a.x,a.y,a.r*2.35,t*.43+a.spin,t);
          c.save();c.setLineDash([10,9]);circle(c,a.x,a.y,a.r+6,'','#ffb97dcb',2.3);
          path(c,[[a.x,a.y],[a.x+a.vx*.82,a.y+a.vy*.82]],'#ffbd88bb',2);c.restore()
        }else if(a.type==='well'){
          c.save();c.translate(a.x,a.y);c.rotate(-t*.6);
          glow(c,0,0,150,'#a057e8');
          for(let n=0;n<4;n++){
            c.rotate(1.57);c.beginPath();c.moveTo(11,-23);c.bezierCurveTo(60,-20,102,30,85,100);c.strokeStyle='#cfacff9a';c.lineWidth=3.5;c.stroke()
          }
          circle(c,0,0,44,'#120726','#ffae91',3);
          circle(c,0,0,58,'','#e2bbff75',1.4);
          for(let k=0;k<6;k++){
            c.rotate(Math.PI/3);
            const r=78+(this.prefs().reduced?27:56-(g.t*35)%56);
            path(c,[[r+12,-6],[r,0],[r+12,6]],'#dbc7ffa9',2)
          }
          c.restore()
        }
      }
    }
    telegraphs(g,threats){
      const c=this.c;
      for(const a of threats){
        const ratio=clamp(1-a.time/a.max,0,1),alpha=(.16+ratio*.23);
        if(a.type==='blast'){
          const storm=a.label==='离子风暴';
          circle(c,a.tx,a.ty,a.width,storm?'rgba(196,60,218,'+alpha+')':'rgba(226,59,25,'+alpha+')',storm?'#ff92f8':'#ff8254',2);
          if(storm){
            const x=a.tx,y=a.ty;
            path(c,[[x+7,y-32],[x-11,y+1],[x+9,y-1],[x-7,y+32]],'#fff0ff',3.4)
          }
          circle(c,a.tx,a.ty,a.width*ratio,'','#ffdfae',3);
          if(!storm){
            path(c,[[a.tx-9,a.ty-9],[a.tx+9,a.ty+9]],'#ffd99c',2);
            path(c,[[a.tx-9,a.ty+9],[a.tx+9,a.ty-9]],'#ffd99c',2)
          }else if(!this.prefs().reduced&&ratio>.68){
            const points=[[a.tx,a.ty]];
            for(let i=1;i<9;i++)points.push([a.tx+12*Math.sin(i*23+g.t*26),a.ty-i*a.width*.115]);
            path(c,points,'#ffc8efcf',2)
          }
        }else if(a.label==='恒星耀斑'){
          c.fillStyle='rgba(239,80,11,'+alpha+')';c.fillRect(0,a.y-a.width,1200,2*a.width);
          for(const dir of [1,-1]){
            const y=a.y+dir*a.width;
            path(c,[[0,y],[1200,y]],'#ffc27a',2.6);
            for(let x=20;x<1200;x+=56){
              const y0=y-dir*ratio*a.width*.85;
              path(c,[[x-11,y0],[x,y0-dir*10],[x+11,y0]],'#fff1ba99',2)
            }
          }
          if(ratio>.84)path(c,[[0,a.y],[1200,a.y]],'#ffdc95b5',8)
        }else{
          const pts=[[a.x,a.y],[a.tx,a.ty]];
          c.save();c.lineCap='round';
          path(c,pts,'rgba(250,76,34,'+alpha+')',a.width*2);c.restore();
          const rush=a.type==='rush',dx=a.tx-a.x,dy=a.ty-a.y,l=Math.hypot(dx,dy)||1;
          c.save();c.setLineDash(rush?[34,14]:[8,10]);c.lineDashOffset=this.prefs().reduced?0:-g.t*44;
          path(c,pts,ratio>.74?'#ffedce':rush?'#ffc079':'#ff8664',2.7);c.restore();
          if(rush){
            circle(c,a.tx,a.ty,a.width,'','#ff895caa',1.8);
            c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(dy,dx));
            for(let i=56+(this.prefs().reduced?0:g.t*90%103);i<l;i+=103){
              path(c,[[i-11,-10],[i,0],[i-11,10]],ratio>.74?'#fff3b4':'#ffcf83',3)
            }
            c.restore()
          }
          for(const side of [-1,1]){
            const x=a.width*dy/l*(1-ratio)*side,y=-a.width*dx/l*(1-ratio)*side;
            path(c,[[a.x+x,a.y+y],[a.tx+x,a.ty+y]],'#ffac779e',1.5)
          }
        }
      }
    }
    alerts(g,threats){
      const c=this.c,p=g.p;
      let imminent=Infinity,kind='',danger;
      for(const a of threats){
        const d=a.type==='blast'?Math.hypot(p.x-a.tx,p.y-a.ty):
          YiQiCore.segmentDistance(p,a,{x:a.tx,y:a.ty});
        if(d<=a.width+p.r+3&&a.time<imminent){danger=a;imminent=a.time;kind=a.type==='rush'?'冲撞':a.label||(a.type==='beam'?'射线':'爆破')}
      }
      if(!danger||danger.type!=='rush'&&(p.barrier>imminent||p.ghost>imminent))return;
      const t=this.prefs().reduced?0:g.t;
      c.save();
      const r=this.small?57:49;
      for(let i=0;i<4;i++){
        const a=i*Math.PI*.5+t*.44;
        c.beginPath();c.arc(p.x,p.y,r,a,a+.97);c.lineWidth=4;
        c.strokeStyle=imminent<.42?'#fff99b':'#ff9254';c.stroke()
      }
      c.translate(p.x,p.y);
      if(this.portrait)c.rotate(-Math.PI/2);
      const top=this.portrait?p.x:p.y,across=this.portrait?720-p.y:p.x,wide=this.portrait?720:1200;
      const magnify=this.small?clamp(.44/this.scale,1,1.55):1;
      const w=this.small?190*magnify:134,h=this.small?38*magnify:28;
      const y=top>r+h+32?-r-h:r+5;
      c.translate(clamp(across,w/2+4,wide-w/2-4)-across,y);
      c.fillStyle='#27100bda';c.fillRect(-w/2,0,w,h);
      c.fillStyle='#ff995c';c.fillRect(-w/2,h-3,w*clamp(danger.time/danger.max,0,1),3);
      c.font='bold '+(this.small?23*magnify:16)+'px Bahnschrift, Microsoft YaHei, sans-serif';
      c.fillStyle='#ffe9ba';c.textAlign='center';c.textBaseline='middle';
      c.fillText(kind+'  '+Math.max(.1,imminent).toFixed(1)+'s',0,h/2-1,w-10);c.restore()
    }
    wake(g,dt,lock){
      const c=this.c,p=g.p,prefs=this.prefs(),t=g.t;
      const compact=prefs.density==='low'||this.slow,speed=Math.hypot(p.vx,p.vy),bank=lock*.34;
      if(prefs.reduced||p.hp<=0){this.trails.length=0;return}
      for(const q of this.trails)q.a+=dt;
      while(this.trails[0]?.a>.43)this.trails.shift();
      if(g.flight!=='battle')return;
      if(p.ghost>0)this.afterburn(g,bank,compact);
      this.trailClock+=dt;
      if(this.trailClock>(compact?.045:.023)){
        this.trailClock=0;
        const s=Math.sin(bank),v=Math.cos(bank),span=this.small?13.3:12.4;
        this.trails.push({x:p.x-s*41,y:p.y+v*41,s:v*span,k:s*span,a:0,vx:p.vx,vy:p.vy});
      }
      if(this.trails.length<2)return;
      c.save();c.lineCap='round';c.lineJoin='round';
      for(let i=1;i<this.trails.length;i++){
        const u=this.trails[i-1],q=this.trails[i],opacity=clamp(1-q.a/.43,0,1),k=.48+clamp(speed/440,0,1)*.52;
        const fromX=u.x-u.vx*u.a*.19,fromY=u.y+u.a*122-u.vy*u.a*.15;
        const toX=q.x-q.vx*q.a*.19,toY=q.y+q.a*122-q.vy*q.a*.15;
        for(const side of [-1,1]){
          const x0=fromX+side*u.s,y0=fromY+side*u.k,x=toX+side*q.s,y=toY+side*q.k;
          stroke(c,x0,y0,x,y,'#168bfd'+alpha(opacity*.29*k),3.7+4.2*opacity);
          if(!compact)stroke(c,x0,y0,x,y,'#87ebff'+alpha(opacity*opacity*.65*k),1+1.5*opacity);
        }
      }
      if(!compact&&speed>110){
        const ax=p.vx/speed,ay=p.vy/speed;
        for(let i=0;i<8;i++){
          const phase=(rnd(i+8)+t*(.34+rnd(i+249)*.24))%1;
          const side=(rnd(i+545)-.5)*205,x=p.x+(15-phase*270)*ax-ay*side,y=p.y+(15-phase*270)*ay+ax*side;
          const op=Math.sin(phase*Math.PI)*clamp((speed-110)/245,0,1)*.32*(.4+rnd(i+68)*.6);
          stroke(c,x,y,x-ax*(9+phase*26),y-ay*(9+phase*26),'#aee8ff'+alpha(op),1.1);
        }
      }
      c.restore();
    }
    afterburn(g,bank,compact){
      const p=g.p,c=this.c,k=clamp(p.ghost/.55,0,1);
      // Keep the arena and collision geometry fixed. Only the outer streaks expand.
      c.save();c.globalCompositeOperation='lighter';
      const fx=600+(p.x-600)*.46,fy=360+(p.y-360)*.46;
      for(let i=0;i<(compact?18:54);i++){
        const angle=rnd(i+912)*arc,dx=Math.cos(angle),dy=Math.sin(angle);
        const rim=Math.min((dx>0?1200-fx:-fx)/dx,(dy>0?720-fy:-fy)/dy);
        const u=(rnd(i+141)+1.6*(1-k))%1,start=rim*(.54+u*.46),end=start+rim*(.05+.34*rnd(i+255))*k;
        c.globalAlpha=k*(1-u)*.58;
        stroke(c,fx+start*dx,fy+start*dy,fx+end*dx,fy+end*dy,i%5?'#71c8ff':'#ffcf80',.8+2.3*rnd(i+641));
      }
      c.translate(p.x,p.y);c.rotate(bank);c.globalAlpha=k;
      for(const side of [-1,1]){
        c.save();c.scale(side,1);
        glow(c,31,19,56,'#067ada');
        for(let n=0;n<3;n++){
          const x=17+n*10,y=29-n*12,span=(.6+.4*k)*(94-17*n);
          const tip=x+span*(.65+n*.26),tail=y+span*(.89-n*.27);
          c.beginPath();c.moveTo(x,y-7);c.lineTo(tip,tail);c.lineTo(x+7,y+12);c.closePath();
          c.fillStyle='#2586ffc7';c.fill();
          stroke(c,x,y,x+(tip-x)*.78,y+(tail-y)*.78,'#86deff',3.1);
          stroke(c,x,y,x+(tip-x)*.46,y+(tail-y)*.46,'#ecffff',2);
        }
        c.restore();
      }
      c.restore();
    }
    targetMark(e,t,small,p,range){
      const c=this.c,r=(e.boss?e.size*.58:e.r)+(small?17:14),phase=.5+.5*Math.sin(t*6);
      c.save();c.translate(e.x,e.y);
      c.rotate(.16);
      corners(c,0,0,r,'#180e09cc',Math.PI*.25);
      for(let i=0;i<4;i++){
        c.rotate(Math.PI*.5);
        arcStroke(c,0,0,r+6,.09,.67,'#f7a044'+alpha(.46+phase*.21),1.2);
        path(c,[[r+4,-10],[r-3,0],[r+4,10]],'#ffcb80',2.1);
        stroke(c,r+8,0,r+14,0,'#fff0c5',1.55);
      }
      c.restore();
      const dist=YiQiCore.distance(p,e);
      if(dist<r+82)return;
      const w=this.portrait?720:1200,h=this.portrait?1200:720;
      const x=this.portrait?720-e.y:e.x,y=this.portrait?e.x:e.y;
      const k=small?clamp(.85/this.scale,1,2):1;
      const px=this.portrait?720-p.y:p.x;
      const pad=r+24+64*k;
      const side=x<pad?1:x>w-pad?-1:x>px?1:-1,offset=side*(r+21),top=clamp(y-11*k,8,h-30*k)-y;
      const out=dist>range+e.r;
      c.save();c.translate(e.x,e.y);if(this.portrait)c.rotate(-Math.PI/2);
      c.translate(offset,top);c.scale(k,k);
      const start=side>0?0:-64;
      c.fillStyle='#120c0bd9';c.fillRect(start,0,64,21);
      c.fillStyle=out?'#ff8b78':'#ffdc9d';c.fillRect(start,19,64*clamp(e.hp/e.max,0,1),2);
      c.font='bold 14px Bahnschrift, sans-serif';c.textAlign='center';
      c.fillText(Math.round(dist)+' m',start+32,15);c.restore();
    }
    fireControl(g){
      // Use the gun's existing selection rule, including module priority and fog range.
      const p=g.p,c=this.c,e=YiQiWeapons.target(g,p,g.range),reduced=this.prefs().reduced;
      if(this.focus!==e){this.focus=e;this.acquire=g.t}
      const locked=p.lock&&g.enemies.find(a=>a.id===p.lock);
      if(locked)this.targetMark(locked,reduced?0:g.t,this.small,p,g.range);
      if(!e||g.flight!=='battle')return;
      const manual=e===locked,hit=clamp(e.hit/.12,0,1),snap=reduced?0:clamp(1-(g.t-this.acquire)/.18,0,1);
      const r=(e.boss?e.size*.58:e.r)+(manual?6:11)+snap*snap*19;
      const d=YiQiCore.distance(p,e);
      if(d<r+26)return;
      c.save();c.translate(e.x,e.y);
      // Restrained split brackets track auto fire. An amber diamond denotes the pilot's pin.
      const color=hit>.55&&!reduced?'#fff7c9':manual?'#ffca76':'#ff795b';
      for(const s of [-1,1]){
        c.save();c.scale(s,1);
        const pts=[[r*.79,-r*.53],[r,-r*.17],[r,r*.17],[r*.79,r*.53]];
        path(c,pts,'#290e17aa',5);path(c,pts,color,this.small?3.5:2.2);
        if(hit>0&&!reduced){
          c.globalAlpha=hit;
          for(const sign of [-1,1])stroke(c,r*.57,sign*r*.57,r*.8,sign*r*.8,'#fffcd6',3.6);
        }
        c.restore();
      }
      c.restore();
      if(!manual&&!this.small&&e.x>r+50&&e.x<1150-r&&e.y>55&&e.y<670){
        const side=e.x>p.x?1:-1;
        this.text(Math.round(d)+' m',e.x+side*(r+33),e.y+5,'#ffe6d4',14);
      }
    }
    ships(g){
      const c=this.c,p=g.p,t=g.t,compact=this.slow||this.prefs().density==='low';
      const a=g.obj?.ally;
      if(a)H.draw(c,a.kind,a.x,a.y,a.kind==='station'?127:90,a.kind==='station'?t*.14:0,t,{thrust:.43,shield:p.barrier>0&&YiQiCore.distance(a,p)<226});
      for(const d of g.drops){
        const color=d.kind==='cell'?'#ffca68':'#8dffbc';
        glow(c,d.x,d.y,30,color);circle(c,d.x,d.y,12,'#102d3f',color,2);
        this.text(d.kind==='cell'?'ϟ':'+',d.x,d.y+6,color,18)
      }
      const flagship=g.boss;
      if(flagship?.modules){
        const b=flagship;
        circle(c,b.x,b.y,b.r+12,'#c764ff1c','#edafff9a',3);
        for(const unit of g.enemies)if(unit.hp>0&&unit.task==='module'){
          const points=[[b.x,b.y],[unit.x,unit.y]];
          path(c,points,'#bf64f835',13);
          path(c,points,'#e69affb3',2);
          const t0=this.prefs().reduced?.4:(g.t*1.17)%1;
          circle(c,b.x+(unit.x-b.x)*t0,b.y+(unit.y-b.y)*t0,5,'#facaff');
          corners(c,unit.x,unit.y,39,'#ffb9fd',.785)
        }
      }
      for(const e of g.enemies){
        if(e.hp<=0||e.escaped)continue;
        if(e.trait==='siphon'&&!g.scanLeft){
          c.save();c.setLineDash([20,13]);circle(c,e.x,e.y,236,'#c65ce609','#fca3ff88',2);c.restore();
          if(YiQiCore.distance(e,p)<236&&p.barrier<=0)path(c,[[e.x,e.y],[p.x,p.y]],'#d67bf7db',3)
        }
        if(e.trait==='bastion'&&!g.scanLeft)circle(c,e.x,e.y,e.r+10,'#4da4ff17','#91cafa',2.8);
        if(e.trait==='volley'){
          for(let i=-1;i<=1;i++)circle(c,e.x+i*11,e.y-e.r-12,3.4,'#ffc566','#59261d',1)
        }
        if(e.kind==='warden'&&!e.task&&!g.scanLeft){
          circle(c,e.x,e.y,150,'#fa4d6e09','#ff798740',1.4)
        }
        H.draw(c,e.task==='anchor'?'anchor':e.kind,e.x,e.y,e.size*(e.boss?1.13:e.task||e.kind==='mine'?1:1.18),e.rot,t,{hit:e.hit/.12,elite:e.elite,phase:e.phase,palette:g.sector.palette,thrust:e.dashTime>0?1:e.fixed||compact&&!e.boss?0:.44,shield:e.invulnerable});
        if(!e.boss&&e.task!=='anchor'&&e.task!=='flag'&&(e.elite||e.hp<e.max||e.task||g.scanLeft>0)){
          c.save();c.translate(e.x,e.y);if(this.portrait)c.rotate(-Math.PI/2);
          const w=e.elite||e.task?54:38,dy=e.r+9;
          c.fillStyle='#220d18';c.fillRect(-w/2,dy,w,4);
          c.fillStyle=e.invulnerable?'#b59aff':e.elite?'#ffc370':'#ff8260';c.fillRect(-w/2,dy,w*e.hp/e.max,4);c.restore()
        }
        if(g.scanLeft&&!e.boss&&p.lock!==e.id)corners(c,e.x,e.y,e.r+9,'#72deedb0');
      }
      if(p.drones>0){
        for(let i=0;i<=(g.up.wing||0);i++){
          const o=YiQiWeapons.wingPoint(g,i);
          H.draw(c,'drone',o.x,o.y,29,0,t,{thrust:.45})
        }
      }
      if(p.barrier>0){
        c.save();c.translate(p.x,p.y);c.rotate(this.prefs().reduced?0:t*.48);
        c.scale(1.23,1.23);
        if(!compact){
          const shell=c.createRadialGradient(0,0,18,0,0,56);
          shell.addColorStop(0,'#32fece00');shell.addColorStop(.73,'#32fece09');shell.addColorStop(1,'#63fede50');
          circle(c,0,0,56,shell);
        }
        circle(c,0,0,55,'#56ffdc0c','#82ffdc65',1.15);
        for(let i=0;i<6;i++){
          c.rotate(arc/6);
          arcStroke(c,0,0,55,.025,.76,'#73ffe1e2',2.7);
          arcStroke(c,0,0,60,.13,.46,'#baffed82',1.2);
          path(c,[[52,6],[56,10],[59,9]],'#dafff4',1.7);
        }
        c.restore();
        if(a)circle(c,p.x,p.y,226,'#72edc509','#82ffdca3',2);
      }
      if(g.scanLeft&&!compact){
        c.save();c.setLineDash([24,38]);circle(c,p.x,p.y,g.range,'','#97f9ff65',1);c.restore()
      }
      if(g.flight!=='defeat'||p.hp>0){
        const bank=clamp(p.vx/340,-1,1),thrust=clamp(.35+p.throttle/340+Math.hypot(p.vx,p.vy)/860,.35,1);
        const extra=this.small?1.27:1.18;
        if(p.ghost>.1)circle(c,p.x,p.y,39*extra,'#adfcff0a','#beffff95',1.8);
        H.draw(c,'pilot',p.x,p.y,75*extra,bank*.34,t,{variant:g.variant,livery:YiQiSave.data.paint.active,thrust,hit:p.hit*2.25,bank});
        c.save();c.translate(p.x,p.y);if(this.portrait)c.rotate(-Math.PI/2);
        for(const side of [-1,1]){
          const shield=side<0,v=shield?p.shield/p.maxShield:p.energy/p.maxEnergy;
          const color=shield?'#77edff':p.energy<10?'#ff7152':'#ffcd81';
          c.save();c.scale(side,1);
          arcStroke(c,0,0,53,-.43,.43,'#011120dd',6);
          arcStroke(c,0,0,53,-.43,.43,'#78acc465',3.8);
          if(v>0)arcStroke(c,0,0,53,.43-.86*v,.43,color,3.8);
          stroke(c,56,0,61,0,color,2);c.restore();
        }
        c.restore();
      }
    }
    missileWake(b,t){
      // Keep visual samples out of the simulation and saved projectiles.
      let points=this.missilePaths.get(b);
      if(!points){points=[];this.missilePaths.set(b,points)}
      if(!points.length||t-points.at(-1).t>=.023)points.push({x:b.x,y:b.y,t});
      while(points.length&&t-points[0].t>.29)points.shift();
      const c=this.c;
      for(let i=0;i<points.length;i++){
        const a=points[i],end=points[i+1]||b,q=1-(t-a.t)/.29;
        stroke(c,a.x,a.y,end.x,end.y,'#8a42ff'+alpha(.32*q),6+7*q);
        stroke(c,a.x,a.y,end.x,end.y,'#cd91ff'+alpha(.77*q),.6+4*q);
        if(q>.37)stroke(c,a.x,a.y,end.x,end.y,'#fff4ff'+alpha(q*q),1.65);
      }
    }
    shots(g){
      const c=this.c,compact=this.prefs().density==='low'||this.slow;
      c.save();c.lineCap='round';
      for(const b of g.bullets){
        const col=b.kind==='drone'?'#edacff':b.kind==='missile'?'#cc8aff':g.weapon.color,x=b.x,y=b.y,u=b.vx,v=b.vy;
        if(b.kind==='missile'){
          if(!compact&&!this.prefs().reduced)this.missileWake(b,g.t);
          else stroke(c,x-u*.069,y-v*.069,x-u*.009,y-v*.009,col+'9c',4.6);
          stroke(c,x-u*.037,y-v*.037,x,y,'#ffe7ff',2.1);
          if(!compact)glow(c,x-u*.01,y-v*.01,27,col);
          c.save();c.translate(x,y);c.rotate(Math.atan2(v,u));
          c.beginPath();c.moveTo(8,0);c.lineTo(0,-3.3);c.lineTo(-9,-3.8);c.lineTo(-6,0);c.lineTo(-9,3.8);c.lineTo(0,3.3);c.closePath();
          c.fillStyle='#fcf2ff';c.fill();c.strokeStyle='#2c1551';c.lineWidth=.8;c.stroke();c.restore();
        }else{
          const drone=b.kind==='drone',back=drone?.027:.069;
          stroke(c,x-u*back,y-v*back,x+u*.006,y+v*.006,col+'3d',drone?6.5:12);
          stroke(c,x-u*back*.73,y-v*back*.73,x+u*.005,y+v*.005,col+'a8',drone?3.2:6);
          stroke(c,x-u*back*.38,y-v*back*.38,x+u*.004,y+v*.004,'#ebffff',drone?1.8:2.35);
          if(!drone&&!compact){
            glow(c,x,y,23,col);circle(c,x,y,3.4,'#e6ffff');
            const m=Math.hypot(u,v)||1,sx=-v/m*5,sy=u/m*5;
            stroke(c,x-u*.028+sx,y-v*.028+sy,x-u*.002+sx,y-v*.002+sy,col+'9c',1.1);
            stroke(c,x-u*.028-sx,y-v*.028-sy,x-u*.002-sx,y-v*.002-sy,col+'9c',1.1);
          }
        }
      }
      for(const b of g.ordnance){
        const x=b.x,y=b.y,u=b.vx,v=b.vy,r=b.r,k=b.color;
        stroke(c,x-u*.12,y-v*.12,x,y,k+'46',r*1.65);
        stroke(c,x-u*.062,y-v*.062,x,y,k+'ce',r*.88);
        glow(c,x,y,r*(compact?2.25:3.4),k);
        circle(c,x,y,r+1.7,'','#291216e0',3.5);
        circle(c,x,y,r,k,'#ffdb9f',1.1);
        circle(c,x,y,r*.42,'#fff0ce');
      }
      c.restore()
    }
    muzzle(g){
      const n=g.stats.shots;
      if(n===this.shotsSeen)return;
      const first=this.shotsSeen<0;this.shotsSeen=n;
      if(first||g.variant===1||!n||g.flight!=='battle')return;
      const recent=g.bullets.filter(b=>b.kind===(g.variant===2?'missile':'rail')).slice(g.variant===2?-2:-1);
      for(const b of recent){
        const angle=Math.atan2(b.vy,b.vx),dx=Math.cos(angle),dy=Math.sin(angle),p=g.p;
        const side=g.variant===2?(recent[0]===b?-1:1)*11:((n%2)?1:-1)*13;
        this.event({type:'muzzle',x:p.x+dx*14-dy*side,y:p.y+dy*14+dx*side,angle,color:g.weapon.color,radius:g.variant===2?16:22});
      }
    }
    effects(dt){
      const c=this.c,prefs=this.prefs(),compact=prefs.density==='low'||this.slow;
      for(const f of this.fx){
        const q=f.time/f.life,t=1-q;
        c.save();c.globalAlpha=clamp(q*1.6,0,1);
        if(f.type==='beam'){
          const pts=[[f.x,f.y],[f.tx,f.ty]],r=f.radius;
          if(!prefs.reduced)path(c,pts,f.color+'33',Math.max(4,r*(1.9+1.1*q)));
          path(c,pts,f.color+'9c',Math.max(2,r*(.74+.8*q)));
          path(c,pts,f.color,Math.max(1.1,r*.43*q));
          path(c,pts,'#fff1c9',Math.max(.8,Math.min(5,r*.24)*q));
          if(!compact&&!prefs.reduced){
            const dx=f.tx-f.x,dy=f.ty-f.y,d=Math.hypot(dx,dy)||1;
            glow(c,f.x,f.y,31+34*q,f.color);glow(c,f.x,f.y,19*q,'#fff7e1');
            for(const side of [-1,1]){
              const sx=-dy/d*r*.87*side,sy=dx/d*r*.87*side;
              stroke(c,f.x+sx,f.y+sy,f.tx+sx,f.ty+sy,f.color+'8a',Math.min(2,1.8*q));
            }
          }
        }else if(f.type==='dash'){
          const dx=f.tx-f.x,dy=f.ty-f.y,d=Math.hypot(dx,dy)||1,r=f.radius;
          if(!prefs.reduced){
            const nx=-dy/d*r,ny=dx/d*r;
            c.beginPath();c.moveTo(f.x-nx*.24,f.y-ny*.24);c.lineTo(f.tx-nx*q,f.ty-ny*q);
            c.lineTo(f.tx+nx*q,f.ty+ny*q);c.lineTo(f.x+nx*.24,f.y+ny*.24);c.closePath();c.fillStyle=f.color+'58';c.fill();
            for(const side of [-1,1])stroke(c,f.x+side*nx*.3,f.y+side*ny*.3,f.tx+nx*side*.76*q,f.ty+ny*side*.76*q,f.color+'d9',1+q*2);
            for(let i=1;i<5;i++){
              const a=i*.18+t*.08,x=f.x+dx*a,y=f.y+dy*a,u=.33+i*.08;
              path(c,[[x-dx*.06+nx*u,y-dy*.06+ny*u],[x,y],[x-dx*.06-nx*u,y-dy*.06-ny*u]],f.color+'a3',1.9*q);
            }
            glow(c,f.tx,f.ty,37+22*q,f.color);
          }
          stroke(c,f.x,f.y,f.tx,f.ty,f.color+'67',r*q);
          stroke(c,f.x,f.y,f.tx,f.ty,'#fff2d8',Math.max(1,4*q));
        }else if(f.type==='chain'){
          const pts=[[f.x,f.y]];
          for(let i=1;i<7;i++)pts.push([f.x+(f.tx-f.x)*i/7+Math.sin(i*58+f.seed)*9,f.y+(f.ty-f.y)*i/7+Math.sin(i*92+f.seed)*11]);
          pts.push([f.tx,f.ty]);path(c,pts,f.color+'66',Math.max(3,f.radius*2.6*q));path(c,pts,f.color,Math.max(1,f.radius*q));
          path(c,pts,'#eaffff',1.6*q);
          if(!compact){glow(c,f.tx,f.ty,28*q,f.color);glow(c,f.x,f.y,21*q,f.color)}
        }else if(f.type==='muzzle'){
          const boost=prefs.reduced?.62:1,r=f.radius*(.58+t*.55)*boost;
          glow(c,f.x,f.y,r*1.5,f.color);
          c.translate(f.x,f.y);c.rotate(f.angle);
          stroke(c,-r*.78,0,r*1.85,0,f.color,Math.max(.8,3.8*q));
          stroke(c,-r*.37,0,r*.82,0,'#f7ffff',Math.max(.5,2.3*q));
          if(!compact&&!prefs.reduced)for(const s of [-1,1])stroke(c,r*.1,0,r*.7,s*r*.4,f.color+'a1',1.35);
        }else if(f.type==='ring'||f.type==='scan'||f.type==='warning'){
          const r=f.radius*(1-q*q),scan=f.type==='scan',warning=f.type==='warning';
          circle(c,f.x,f.y,r,warning?f.color+'17':'',f.color+'3a',scan?10+q*8:7+q*7);
          circle(c,f.x,f.y,r,'',f.color,scan?1.3+q:2.7+q*2.6);
          if(!compact&&!prefs.reduced){
            const k=scan?.945:.85;
            for(let i=0;i<6;i++){
              const a=i*arc/6+t*.4;
              arcStroke(c,f.x,f.y,r*k,a,a+.42,f.color+'b6',1.4);
              if(!warning&&!scan)arcStroke(c,f.x,f.y,r*.71,a+.52,a+.67,'#faffff8c',1.4);
            }
          }
        }else if(f.type==='boom'){
          this.blast(f,q,t,compact,prefs.reduced);
        }else if(f.type==='hit'||f.type==='hurt'){
          glow(c,f.x,f.y,(f.type==='hurt'?41:30)*q,f.color);
          if(f.type==='hurt'){
            const r=41+t*26;
            circle(c,f.x,f.y,r,'',f.color+'38',8*q);
            for(let n=0;n<8;n++){
              const a=n*arc/8+f.seed*.72;
              arcStroke(c,f.x,f.y,r,a-.25,a+.25,f.color,2.7*q);
              if(!compact)stroke(c,f.x+r*Math.cos(a),f.y+r*Math.sin(a),f.x+(r+17*q)*Math.cos(a),f.y+(r+17*q)*Math.sin(a),'#ffe9bf',1.8*q);
            }
          }else if(!prefs.reduced&&t<.6){
            const radius=4+13*q,a=rnd(f.seed)*arc,dx=Math.cos(a)*radius,dy=Math.sin(a)*radius;
            stroke(c,f.x-dx,f.y-dy,f.x+dx,f.y+dy,'#f4ffff',2.4*q);
            stroke(c,f.x-dy*.52,f.y+dx*.52,f.x+dy*.52,f.y-dx*.52,f.color,2*q);
          }
          if(prefs.damage&&f.amount>0){
            const big=f.amount>=25,dy=18+(prefs.reduced?6:44*t);
            const x=clamp(f.x+(this.portrait?-dy:24),28,1172),y=clamp(f.y-(this.portrait?24:dy),23,695);
            this.text((f.type==='hurt'?'–':'')+Math.ceil(f.amount),x,y,f.type==='hurt'?f.color:big?'#ffcb75':'#fff8e5',big?24:17);
          }
        }else if(f.type==='heal'){
          circle(c,f.x,f.y,20+t*44,'','#67ffd3',2);
          if(f.text)this.text(f.text,f.x,f.y-27-23*t,'#92ffdd',18)
        }
        c.restore();f.time-=dt
      }
      c.save();
      for(const a of this.particles){
        const q=clamp(a.life/a.max,0,1);
        c.globalAlpha=q;
        if(a.chip){
          const d=a.size;
          c.save();c.translate(a.x,a.y);c.rotate(a.a);
          c.beginPath();c.moveTo(-d*.9,0);c.lineTo(d*.4,-d*.42);c.lineTo(d*.63,d*.27);c.lineTo(-d*.11,d*.48);c.closePath();
          c.fillStyle='#221b28';c.fill();stroke(c,-d*.78,0,d*.35,-d*.42,a.color,1.2);c.restore();
          a.a+=a.spin*dt;
        }else{
          const s=.025+.039*q;
          stroke(c,a.x-a.vx*s,a.y-a.vy*s,a.x,a.y,a.color,.8+q*1.7);
          if(!compact&&q>.42)stroke(c,a.x-a.vx*.012,a.y-a.vy*.012,a.x,a.y,'#fff2c6',.69+q*.64);
        }
        a.x+=a.vx*dt;a.y+=a.vy*dt;
        const drag=Math.exp(-dt*(a.chip?1.4:3.25));a.vx*=drag;a.vy*=drag;a.life-=dt;
      }
      c.restore();this.fx=this.fx.filter(a=>a.time>0);this.particles=this.particles.filter(a=>a.life>0)
    }
    blast(f,q,t,compact,reduced){
      const c=this.c,r=f.radius,x=f.x,y=f.y,size=r*(.58+t*.87),a=rnd(f.seed+832)*arc;
      glow(c,x,y,r*(1.17+t*1.14),f.color);
      if(!reduced){
        const count=compact?1:r>65?3:2;
        for(let i=0;i<count;i++){
          const index=(f.seed+i)%4,theta=a+i*arc/count,k=.62+i*.078;
          c.save();c.translate(x+Math.cos(theta)*r*t*k,y+Math.sin(theta)*r*t*k);c.rotate(theta+t*.7);
          c.globalAlpha*=Math.min(.92,q*1.36);
          c.drawImage(flameTile(f.color,index),-size,-size,size*2,size*2);c.restore();
        }
      }
      const wave=r*(.38+1.43*(1-q*q));
      circle(c,x,y,wave,'',f.color+'70',2+4.2*q);
      if(!compact&&!reduced){
        for(let i=0;i<4;i++){
          const spin=a+i*arc/4;
          arcStroke(c,x,y,wave*(1.08+i*.043),spin,spin+.67,'#ffcda692',1.4*q);
        }
      }
      if(t<.3){
        const sharp=1-t/.3;
        glow(c,x,y,r*sharp*.92,'#fff0cc');
        if(!reduced&&r>=28){
          const streak=r*sharp*(r>65?2.15:1.73);
          stroke(c,x-streak,y,x+streak,y,'#fff1b75c',1+8*sharp);
          stroke(c,x-streak*.71,y,x+streak*.71,y,'#fff5da',Math.max(.7,2.1*sharp));
          circle(c,x,y,r*(.27+.2*sharp),'#ffffe7'+alpha(sharp*.51));
        }
      }
    }
    radar(g){
      const c=this.r,w=c.canvas.width/2,h=c.canvas.height/2;
      c.save();c.translate(w,h);c.clearRect(-w,-h,w*2,h*2);
      if(this.portrait)c.rotate(Math.PI/2);
      const r=Math.min(w,h)-13;
      circle(c,0,0,r,'#010a19a8','#62e0fa94',2.4);
      c.save();
      for(let k=0;k<60;k++){
        c.rotate(arc/60);stroke(c,r+3,0,r+(k%5===0?11:6),0,k%5===0?'#b4fbff':'#477992',k%5===0?2.6:1.6);
      }
      c.restore();
      for(let i=1;i<=3;i++)circle(c,0,0,r*i/3,'','#81bcd84f',1.5);
      path(c,[[-r,0],[r,0]],'#b9e1f83a');path(c,[[0,-r],[0,r]],'#b9e1f83a');
      const t=this.prefs().reduced?0:g.t*.9;
      c.save();c.rotate(t);
      const fan=c.createConicGradient(-.98,0,0);fan.addColorStop(0,'#47faff00');fan.addColorStop(.155,'#25e5ff47');fan.addColorStop(1,'#25e5ff00');
      c.beginPath();c.moveTo(0,0);c.arc(0,0,r,-.98,0);c.closePath();c.fillStyle=fan;c.fill();c.restore();
      path(c,[[0,0],[r*Math.cos(t),r*Math.sin(t)]],'#75f9ff8a',1.8);
      for(const e of [...g.enemies,g.p,g.objective].filter(Boolean)){
        const u=(e.x-600)/600,v=(e.y-360)/360,f=r*.96/Math.max(1,Math.hypot(u,v));
        const x=u*f,y=v*f;
        if(e===g.p){
          path(c,[[x-9,y+7],[x,y-8],[x+9,y+7],[x,y+3],[x-9,y+7]],'#f1ffff',3.5);
        }else{
          if(e.id===g.p.lock||e.boss)corners(c,x,y,12,'#ffb563',.785);
          circle(c,x,y,e.boss?7:5,e.kind?'#ff7650':'#84efc8','#fff6d6',1.2)
        }
      }
      c.restore()
    }
    draw(g,dt,redrawRadar=true){
      const c=this.c,t=g.t,s=this.prefs().reduced?0:this.shake;
      c.save();
      if(s>.02)c.translate(s*Math.cos(t*151),s*Math.sin(t*103));
      this.shake=s*Math.exp(-13*dt);
      this.space(g);
      c.beginPath();c.rect(0,0,1200,720);c.clip();
      YiQiObjectives.draw(c,g,this.small,this.portrait,this.scale);
      this.wake(g,dt,clamp(g.p.vx/340,-1,1));
      const threats=g.threats.length?g.threats.map(a=>YiQiFoes.trajectory(g,a)).filter(Boolean):g.threats;
      this.locked=g.p.lock;
      this.telegraphs(g,threats);this.ships(g);this.muzzle(g);this.effects(dt);this.fireControl(g);this.shots(g);this.alerts(g,threats);
      // Keep the collision core legible through overlapping impact glows.
      if(g.p.hp>0){
        circle(c,g.p.x,g.p.y,this.small?7.5:4.8,'#f1ffff','#061420',2.5);
        if(g.p.hit>0)circle(c,g.p.x,g.p.y,13,'','#c1ffff',1.7)
      }
      if(g.flight==='jump'){
        const f=clamp(1-g.jumpClock/.68,0,1),reduced=this.prefs().reduced,compact=this.slow||this.prefs().density==='low';
        c.save();c.translate(g.p.x,g.p.y);
        c.globalAlpha=reduced?.27:Math.min(.85,Math.sin(f*.92*Math.PI));
        glow(c,0,0,198+f*280,'#248fff');
        circle(c,0,0,85+f*340,'','#a3efff85',3+f*7);
        for(let i=0;i<(reduced?0:compact?36:84);i++){
          const a=rnd(i+100)*arc,r=28+f*f*490+rnd(342+i)*580,n=44+rnd(1083+i)*190*f;
          const x=Math.cos(a),y=Math.sin(a);
          stroke(c,r*x,r*y,(r+n)*x,(r+n)*y,i%4===0?'#faffff':'#78ddff80',.9+rnd(i+612)*2.8);
        }
        c.restore()
      }
      if(g.danger>0||g.p.hp<.25*g.p.maxHp){
        if(!this.damageShade){
          const edge=c.createRadialGradient(600,360,355,600,360,733);
          edge.addColorStop(0,'#cc382400');edge.addColorStop(.68,'#bd281d0a');edge.addColorStop(1,'#ed432d98');this.damageShade=edge;
        }
        const a=g.danger>0?.24+.55*clamp(g.danger/.42,0,1):.32;
        c.save();c.globalAlpha=a;c.fillStyle=this.damageShade;c.fillRect(0,0,1200,720);
        c.strokeStyle='#ff64357b';c.lineWidth=6;c.strokeRect(1.5,1.5,1197,717);c.restore()
      }
      c.restore();
      if(redrawRadar&&this.radarOn)this.radar(g)
    }
  }
  globalThis.YiQiDisplay=Display;
})();
