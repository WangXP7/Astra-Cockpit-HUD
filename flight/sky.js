/* Fixed orbital structures are rasterized once per sector. World units 1200 x 720. */
(() => {
  'use strict';
  const tau=Math.PI*2;
  const swatches=[
    ['#80def8','#90b3da','#010b18'],['#ffe0a1','#f49451','#100800'],
    ['#b3e1ff','#8077cd','#120e24'],['#f5abff','#946adc','#160729'],
    ['#64d3c2','#5098a6','#001218'],['#caeeff','#82cdf0','#06162a'],
    ['#ffe099','#e78936','#201007'],['#89e3cc','#7eb4cc','#010e19'],
    ['#deebff','#9cb1c5','#0c1c2b'],['#75d3ff','#547fd3','#01101a'],
    ['#ffc185','#c95f48','#220508'],['#f1e3ff','#ae8ae8','#1e0b34']
  ];
  function circle(c,x,y,r,fill,border,w=1,start=0,end=tau){
    c.beginPath();c.arc(x,y,r,start,end);
    if(fill){c.fillStyle=fill;c.fill()}
    if(border){c.lineWidth=w;c.strokeStyle=border;c.stroke()}
  }
  function gradient(c,x,y,r,color,intensity='55'){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color+intensity);g.addColorStop(.26,color+'21');g.addColorStop(1,color+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  }
  function slab(c,x,y,w,h,fill){
    c.fillStyle=fill;c.fillRect(x,y,w,h)
  }
  function lathe(c,x,y,r,tilt,ratio,palette,rand){
    c.save();c.translate(x,y);c.rotate(tilt);c.scale(1,ratio);
    const [hot,cold,deep]=palette;
    circle(c,0,0,r,null,deep,r*.098);
    circle(c,0,0,r*1.048,null,cold+'67',1.2);
    circle(c,0,0,r*.96,null,cold+'5d',1.2);
    for(let i=0;i<128;i++){
      c.rotate(tau/128);
      const length=.033+rand()*.012;
      circle(c,0,0,r*(.994+rand()*.01),null,cold+'35',r*(.01+rand()*.06),0,length);
      if(i%8===1){
        slab(c,r*.874,-8,r*.21,16,deep);slab(c,r*.892,-7,r*.18,1.7,cold+'ba');
        for(let j=0;j<8;j++)slab(c,r*.917+j*r*.016,-5,r*.013,6,rand()<.45?hot+'c5':'#677b8e55');
        if(i%16===1){
          slab(c,r*.94,-5,r*.16,2,'#d3ccbaab');
          gradient(c,r*1.095,-5,26,hot,'bf')
        }
      }else if(rand()<.55)slab(c,r*.974,-.5,4+rand()*10,1.3,hot+'aa')
    }
    c.restore()
  }
  function crescent(c,x,y,r,rot,palette,rand){
    const [hot,col,deep]=palette;
    c.save();c.translate(x,y);c.rotate(rot);
    const shade=c.createRadialGradient(-.64*r,-.83*r,0,0,0,1.22*r);
    shade.addColorStop(0,col+'bd');shade.addColorStop(.16,col+'59');shade.addColorStop(.5,deep);shade.addColorStop(1,'#01050b');
    circle(c,0,0,r,shade);
    c.save();c.beginPath();c.arc(0,0,r,0,tau);c.clip();
    for(let i=0;i<660;i++){
      const x=(rand()*2-1)*r,y=(rand()*2-1)*r;
      if(x+y>r*.1)continue;
      const a=rand()*r*.052;
      circle(c,x,y,a,deep+'19',hot+'17',Math.max(.4,a*.17),.06,3.77);
    }
    c.restore();
    for(let i=0;i<8;i++)circle(c,0,0,r+i*.8,null,hot+'1a',1.3,2.81+i*.062,5.28-i*.052);
    circle(c,0,0,r,null,hot+'92',1.6,3.13,4.9);
    c.restore()
  }
  function flares(c,x,y,r,pal,rand){
    const [hot,col]=pal;
    gradient(c,x,y,r*1.66,col,'a5');
    c.save();c.translate(x,y);
    for(let j=0;j<32;j++){
      c.rotate(tau/32);
      const twist=rand()*.3;
      c.beginPath();c.moveTo(r*.86,-22);c.quadraticCurveTo(r*(1+twist),68,r*.72,77);
      c.lineWidth=1+rand()*3;c.strokeStyle=col+'75';c.stroke();
    }
    for(let j=0;j<19;j++)circle(c,0,0,r+j*.84,null,hot+'24',2,j*.03,6.2-j*.04);
    const g=c.createRadialGradient(0,0,0,0,0,r);
    g.addColorStop(0,hot);g.addColorStop(.62,col);g.addColorStop(.9,'#e26527');g.addColorStop(1,hot);
    circle(c,0,0,r,g);
    for(let i=0;i<420;i++){
      const x=rand()*2*r-r,y=rand()*2*r-r;
      if(Math.hypot(x,y)<r)circle(c,x,y,1+rand()*2,rand()<.5?'#ffd88554':'#c4382845')
    }
    c.restore()
  }
  function belt(c,x,y,tilt,rand,pal,frost){
    c.save();c.translate(x,y);c.rotate(tilt);
    for(let i=0;i<460;i++){
      const X=rand()*1810-730,Y=(rand()+rand()-1)*106;
      const r=1.2+Math.pow(rand(),7)*21;
      c.save();c.translate(X,Y);c.rotate(rand()*6.28);c.scale(r,r*(.33+rand()*.67));
      const material=c.createLinearGradient(-1,-1,.6,.5);material.addColorStop(0,pal[0]+'ae');material.addColorStop(.32,pal[1]+'66');material.addColorStop(1,pal[2]+'ca');
      c.beginPath();
      const sides=frost?4:8;
      for(let j=0;j<sides;j++){
        const a=tau*j/sides,k=.63+rand()*.58;
        c.lineTo(Math.cos(a)*k,Math.sin(a)*k)
      }
      c.closePath();c.fillStyle=material;c.fill();
      if(r>7){c.lineWidth=.05;c.strokeStyle=pal[0]+'67';c.stroke()}
      c.restore()
    }
    c.restore()
  }
  function drawBase(g,scale){
    const n=g.sector.id,pal=swatches[n%12];
    const cv=document.createElement('canvas');cv.width=1260*scale;cv.height=780*scale;
    const c=cv.getContext('2d');c.scale(scale,scale);c.translate(30,30);
    let seed=(n+291)*11317;
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    const hoop=(...args)=>lathe(c,...args,pal,rng),moon=(...args)=>crescent(c,...args,pal,rng);
    switch(n){
      case 0:hoop(952,5,331,-.48,.41);moon(177,112,45,.8);break;
      case 1:belt(c,278,478,-.51,rng,pal,false);hoop(-70,641,304,.42,.73);break;
      case 2:moon(1164,113,144,.26);hoop(1127,126,309,-.49,.29);hoop(1127,126,332,-.49,.29);break;
      case 3:for(let i=0;i<6;i++)gradient(c,165+i*195,272+Math.cos(i)*221,234,pal[1]);hoop(121,770,362,-.86,.32);break;
      case 4:moon(917,690,79,.25);hoop(565,-105,527,.17,.61);hoop(570,-113,464,.17,.59);break;
      case 5:moon(160,116,103,-.25);belt(c,375,136,.42,rng,pal,true);break;
      case 6:flares(c,1100,57,141,pal,rng);hoop(868,51,459,.59,.38);break;
      case 7:moon(292,191,172,1.02);hoop(412,105,346,-1.17,.28);hoop(438,116,337,-1.17,.25);break;
      case 8:belt(c,315,100,.22,rng,pal,true);belt(c,1097,558,.4,rng,pal,true);moon(1040,430,50,1.2);break;
      case 9:moon(-80,340,324,1.92);hoop(-80,381,441,-.55,.33);moon(895,629,54,1.52);break;
      case 10:flares(c,114,-77,233,pal,rng);moon(945,598,91,.54);belt(c,1000,600,-.43,rng,pal,false);break;
      case 11:moon(922,549,58,-.2);hoop(602,340,659,-.3,.69);hoop(602,340,621,-.3,.68);break
    }
    return cv
  }
  let plate=null,match='';
  function layer(c,g,settings,small,slow){
    const n=g.sector.id,res=small||slow||settings.density==='low'?1:1.3;
    const key=n+'-'+res;
    if(key!==match){plate=drawBase(g,res);match=key}
    const t=settings.reduced?0:g.t;
    const x=settings.reduced?0:(600-g.p.x)*.026;
    const y=settings.reduced?0:(360-g.p.y)*.026;
    c.save();
    c.globalAlpha=n===0?.72:.82;
    c.drawImage(plate,-30+x+5*Math.cos(t*.05),-30+y+5*Math.sin(t*.1),1260,780);
    c.restore()
  }
  globalThis.AstraSky={layer,swatches};
})();
