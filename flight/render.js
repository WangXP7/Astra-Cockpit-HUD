/* Cockpit exterior and flight instruments. Logical playfield 1200 x 720. */
(() => {
  'use strict';
  const {clamp}=AstraCore,H=AstraHulls,arc=Math.PI*2;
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
  function corners(c,x,y,r,color,spin=0){
    c.save();c.translate(x,y);c.rotate(spin);
    for(let i=0;i<4;i++){c.rotate(Math.PI/2);path(c,[[-r,-r*.53],[-r,-r],[-r*.53,-r]],color,2.2)}
    c.restore()
  }
  class Display{
    constructor(canvas,radar,getSettings){
      this.el=canvas;this.c=canvas.getContext('2d',{alpha:false});
      this.r=radar.getContext('2d');this.prefs=getSettings;this.particles=[];this.fx=[];this.trails=[];
      this.portrait=false;this.prevT=0;this.shake=0;this.slow=false;
      this.resize();
    }
    reset(){this.fx.length=this.trails.length=this.particles.length=0;this.shake=0;this.prevT=0}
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
      const d={hit:.26,heal:.72,ring:.49,boom:.58,warning:.9,scan:.88,beam:.22,chain:.21,dash:.3,hurt:.44}[e.type];if(!d)return;
      if(e.type==='hurt'||e.type==='boom'&&e.radius>60)this.shake=prefs.reduced?0:5;
      const f={...e,time:d,life:d,radius:e.radius||21,color:e.color||'#ff835a'};
      if(e.type==='hurt'&&!e.hull)this.shake=prefs.reduced?0:2.3;
      if(this.fx.length<100||e.type==='hurt')this.fx.push(f);
      if((e.type==='hit'||e.type==='boom'||e.type==='heal')&&!prefs.reduced){
        const count=e.type==='boom'?(e.radius>50?78:25):5;
        const cap=prefs.density==='low'||this.slow?42:345;
        for(let i=0;i<count&&this.particles.length<cap;i++){
          const t=Math.random()*arc,v=Math.random()*300+50,dur=.11+Math.random()*(e.type==='hit'?.18:.52);
          this.particles.push({x:e.x,y:e.y,vx:Math.cos(t)*v,vy:Math.sin(t)*v,life:dur,max:dur,color:i%4===0?'#ffebb7':f.color});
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
      AstraSky.layer(c,g,this.prefs(),this.small,compact);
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
      const [tint,dark,name]=palettes[g.sector.palette||0],img=fieldImage(name);
      const sparse=this.prefs().density==='low'||this.slow;
      if(sparse){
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
      }else this.horizon(c,g,t,p,dark,img,false);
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
    telegraphs(g){
      const c=this.c;
      for(const a of g.threats){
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
          path(c,pts,'rgba(250,76,34,'+alpha+')',a.width*2);
          const rush=a.type==='rush',dx=a.tx-a.x,dy=a.ty-a.y,l=Math.hypot(dx,dy)||1;
          c.save();c.setLineDash(rush?[34,14]:[8,10]);c.lineDashOffset=this.prefs().reduced?0:-g.t*44;
          path(c,pts,ratio>.74?'#ffedce':rush?'#ffc079':'#ff8664',2.7);c.restore();
          if(rush){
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
    alerts(g){
      const c=this.c,p=g.p;
      let imminent=Infinity,kind='',danger;
      for(const a of g.threats){
        const d=a.type==='blast'?Math.hypot(p.x-a.tx,p.y-a.ty):
          AstraCore.segmentDistance(p,a,{x:a.tx,y:a.ty});
        if(d<=a.width+p.r+3&&a.time<imminent){danger=a;imminent=a.time;kind=a.type==='rush'?'冲撞':a.label||(a.type==='beam'?'射线':'爆破')}
      }
      if(!danger||p.barrier>imminent||p.ghost>imminent)return;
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
      c.fillText(kind+'  '+imminent.toFixed(1)+'s',0,h/2-1,w-10);c.restore()
    }
    ships(g){
      const c=this.c,p=g.p,t=g.t,compact=this.slow||this.prefs().density==='low';
      const a=g.obj?.ally;
      if(a)H.draw(c,a.kind,a.x,a.y,a.kind==='station'?127:90,a.kind==='station'?t*.14:0,t,{thrust:.43,shield:p.barrier>0&&AstraCore.distance(a,p)<226});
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
          if(AstraCore.distance(e,p)<236&&p.barrier<=0)path(c,[[e.x,e.y],[p.x,p.y]],'#d67bf7db',3)
        }
        if(e.trait==='bastion'&&!g.scanLeft)circle(c,e.x,e.y,e.r+10,'#4da4ff17','#91cafa',2.8);
        if(e.trait==='volley'){
          for(let i=-1;i<=1;i++)circle(c,e.x+i*11,e.y-e.r-12,3.4,'#ffc566','#59261d',1)
        }
        if(e.kind==='warden'&&!e.task&&!g.scanLeft){
          circle(c,e.x,e.y,150,'#fa4d6e09','#ff798740',1.4)
        }
        H.draw(c,e.task==='anchor'?'anchor':e.kind,e.x,e.y,e.size,e.rot,t,{hit:e.hit/.12,elite:e.elite,phase:e.phase,palette:g.sector.palette,thrust:e.dashTime>0?1:e.fixed||compact&&!e.boss?0:.44,shield:e.invulnerable});
        if(e.task!=='anchor'&&e.task!=='flag'&&(e.elite||e.boss||e.hp<e.max||e.task||g.scanLeft>0)){
          c.save();c.translate(e.x,e.y);if(this.portrait)c.rotate(-Math.PI/2);
          const w=e.boss?132:e.elite||e.task?54:38,dy=e.r+9;
          c.fillStyle='#220d18';c.fillRect(-w/2,dy,w,4);
          c.fillStyle=e.invulnerable?'#b59aff':e.elite?'#ffc370':'#ff8260';c.fillRect(-w/2,dy,w*e.hp/e.max,4);c.restore()
        }
        if(p.lock===e.id||g.scanLeft&&e.id!==p.lock){
          const locked=p.lock===e.id;
          corners(c,e.x,e.y,e.r+9,locked?'#ffda73':'#72deedb0',locked?Math.PI/4:0)
        }
      }
      if(p.drones>0){
        for(let i=0;i<=(g.up.wing||0);i++){
          const o=AstraWeapons.wingPoint(g,i);
          H.draw(c,'drone',o.x,o.y,29,0,t,{thrust:.45})
        }
      }
      if(p.barrier>0){
        circle(c,p.x,p.y,55,'#56ffdc25','#82ffdc',3);
        if(a)circle(c,p.x,p.y,226,'#72edc509','#82ffdca3',2);
      }
      if(g.scanLeft&&!compact){
        c.save();c.setLineDash([24,38]);circle(c,p.x,p.y,g.range,'','#97f9ff65',1);c.restore()
      }
      if(g.flight!=='defeat'||p.hp>0){
        const bank=clamp(p.vx/340,-1,1);
        const extra=this.small?1.11:1;
        if(p.ghost>.1)circle(c,p.x,p.y,39*extra,'#adfcff0a','#beffff95',1.8);
        H.draw(c,'pilot',p.x,p.y,67*extra,bank*.23,t,{variant:g.variant,livery:AstraSave.data.paint.active,thrust:.38+p.throttle/195,hit:p.hit*2.25,bank});
        circle(c,p.x,p.y,4,'#d9ffff','#061a22',1.4);
        for(const side of [-1,1])path(c,[[p.x+side*28,p.y+8],[p.x+side*36,p.y+8],[p.x+side*42,p.y+3]],'#95f5ff',2)
      }
    }
    shots(g){
      const c=this.c;
      for(const b of g.bullets){
        const col=b.kind==='drone'?'#edacff':g.weapon.color;
        path(c,[[b.x-b.vx*.038,b.y-b.vy*.038],[b.x,b.y]],col+'70',6);
        path(c,[[b.x-b.vx*.021,b.y-b.vy*.021],[b.x,b.y]],col,2.7);
        if(b.kind==='missile')glow(c,b.x,b.y,16,col);
        circle(c,b.x,b.y,2.8,'#ffffff')
      }
      for(const b of g.ordnance){
        path(c,[[b.x-b.vx*.09,b.y-b.vy*.09],[b.x,b.y]],b.color+'83',b.r);
        glow(c,b.x,b.y,b.r*3.5,b.color);
        circle(c,b.x,b.y,b.r,b.color,'#fff2c9',1);
        circle(c,b.x,b.y,b.r*.53,'#fffccc');
      }
    }
    effects(dt){
      const c=this.c, prefs=this.prefs();
      for(const f of this.fx){
        const q=f.time/f.life,t=1-q;
        c.save();c.globalAlpha=clamp(q*1.6,0,1);
        if(['beam','dash','chain'].includes(f.type)){
          const pts=[[f.x,f.y]];
          if(f.type==='chain')for(let i=1;i<7;i++)pts.push([f.x+(f.tx-f.x)*i/7+Math.sin(i*58)*12,f.y+(f.ty-f.y)*i/7+Math.sin(i*92)*14]);
          pts.push([f.tx,f.ty]);path(c,pts,f.color+'6a',Math.max(3,f.radius*1.7*q));path(c,pts,f.color,Math.max(1,f.radius*q));
          path(c,pts,'#fff6db',2.4*q)
        }else if(f.type==='ring'||f.type==='scan'||f.type==='warning'){
          const r=f.radius*(1-q*q);circle(c,f.x,f.y,r,f.type==='scan'?'#75eaff0a':f.color+'17',f.color,3*q+1);
          circle(c,f.x,f.y,r*.92,'',f.color+'9a',1.2)
        }else if(f.type==='boom'){
          glow(c,f.x,f.y,f.radius*(1.45+t),f.color);circle(c,f.x,f.y,f.radius*(1-q*q),'',f.color,3*q);
          glow(c,f.x,f.y,f.radius*q,'#ffeacc');
          if(!prefs.reduced&&f.radius>=28){
            path(c,[[f.x-f.radius*q*2.7,f.y],[f.x+f.radius*q*2.7,f.y]],'#ffe6af9e',1.8+3*q);
            c.save();c.translate(f.x,f.y);c.scale(1,.34);circle(c,0,0,f.radius*(1.3+t),'','#ffbd858a',3*q);c.restore()
          }
        }else if(f.type==='hit'||f.type==='hurt'){
          glow(c,f.x,f.y,q*34,f.color);
          if(f.type==='hurt'){
            const r=41+t*26;
            circle(c,f.x,f.y,r,'',f.color,4*q);
            for(let n=0;n<8;n++){
              const a=n*arc/8;
              path(c,[[f.x+r*Math.cos(a),f.y+r*Math.sin(a)],[f.x+(r+17*q)*Math.cos(a),f.y+(r+17*q)*Math.sin(a)]],f.color,3)
            }
          }
          if(prefs.damage&&(f.amount>=10||f.type==='hurt'))this.text((f.type==='hurt'?'–':'')+Math.ceil(f.amount),f.x+16,f.y-18-44*t,f.type==='hurt'?f.color:'#fff3cb',16)
        }else if(f.type==='heal'){
          circle(c,f.x,f.y,20+t*44,'','#67ffd3',2);
          if(f.text)this.text(f.text,f.x,f.y-27-23*t,'#92ffdd',18)
        }
        c.restore();f.time-=dt
      }
      c.save();
      for(const a of this.particles){
        c.globalAlpha=clamp(a.life/a.max,0,1);
        path(c,[[a.x,a.y],[a.x+a.vx*.035,a.y+a.vy*.035]],a.color,2);
        a.x+=a.vx*dt;a.y+=a.vy*dt;a.vx*=1-dt*2;a.vy*=1-dt*2;a.life-=dt
      }
      c.restore();this.fx=this.fx.filter(a=>a.time>0);this.particles=this.particles.filter(a=>a.life>0)
    }
    radar(g){
      const c=this.r,w=c.canvas.width/2,h=c.canvas.height/2;
      c.save();c.translate(w,h);c.clearRect(-w,-h,w*2,h*2);
      if(this.portrait)c.rotate(Math.PI/2);
      const r=Math.min(w,h)-9;
      for(let i=1;i<=3;i++)circle(c,0,0,r*i/3,'','#81bcd84f',1.5);
      path(c,[[-r,0],[r,0]],'#b9e1f83a');path(c,[[0,-r],[0,r]],'#b9e1f83a');
      const t=this.prefs().reduced?0:g.t*.9;
      path(c,[[0,0],[r*Math.cos(t),r*Math.sin(t)]],'#75f9ff8a',1.8);
      for(const e of [...g.enemies,g.p,g.objective].filter(Boolean)){
        const x=(e.x-600)/600*r*.86,y=(e.y-360)/360*r*.84;
        circle(c,x,y,e===g.p?6:e.boss?8:4,e===g.p?'#defeff':e.kind?'#ff8764':'#84efc8')
      }
      c.restore()
    }
    draw(g,dt,redrawRadar=true){
      const c=this.c,t=g.t,s=this.shake;
      c.save();
      if(s>.02){c.translate(s*Math.cos(t*151),s*Math.sin(t*103));this.shake*=Math.exp(-12*dt)}
      this.space(g);
      c.beginPath();c.rect(0,0,1200,720);c.clip();
      AstraObjectives.draw(c,g,this.small,this.portrait,this.scale);
      this.telegraphs(g);this.ships(g);this.effects(dt);this.shots(g);this.alerts(g);
      // Keep the collision core legible through overlapping impact glows.
      if(g.p.hp>0){
        circle(c,g.p.x,g.p.y,this.small?7.5:5.1,'#f1ffff','#061420',2.5);
        if(g.p.hit>0)circle(c,g.p.x,g.p.y,13,'','#c1ffff',1.7)
      }
      if(g.flight==='jump'){
        const f=1-g.jumpClock/.68;c.save();c.translate(600,360);
        for(let i=0;i<80;i++){
          const a=rnd(i+100)*arc,r=28+f*380+rnd(342+i)*350;
          path(c,[[r*Math.cos(a),r*Math.sin(a)],[(r+135)*Math.cos(a),(r+135)*Math.sin(a)]],'#beffff8a',1.8)
        }
        c.restore()
      }
      if(g.danger>0||g.p.hp<.25*g.p.maxHp){
        const a=g.danger>0?.65:.32;
        c.strokeStyle='rgba(253,86,43,'+a+')';c.lineWidth=g.danger>0?18:7;c.strokeRect(0,0,1200,720)
      }
      c.restore();
      if(redrawRadar&&this.radarOn)this.radar(g)
    }
  }
  globalThis.AstraDisplay=Display;
})();
