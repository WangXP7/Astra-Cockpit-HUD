/* ASTRA • shipyard. Original vector sculpts rasterized once per hull/surface.
 * Local coordinates use a 200-unit keel. The flight centre stays at (0,0). */
(() => {
  'use strict';
  const PI = Math.PI, TAU = 2 * PI;
  const ink = '#06111f', dark = '#102339', steel = '#708999', white = '#f3efe2';
  const aqua = '#4ffbff', gold = '#ffb535', violet = '#d985ff', vermilion = '#ff593b';
  const armament = [aqua, gold, violet];
  const accents = ['#d45218', '#c36a24', '#c85b1d', '#d96329', '#c34319', '#d46e27'];
  // Index zero is the original ceramic finish. Sector finishes follow campaign order.
  // Only the name, paint chip and description are needed by the hangar.
  const finishes=[
    ['原厂象牙','#e8e1cf','象牙白陶瓷覆板配橙色斜纹，保留出厂双蓝焰。','#d45218','#ffc777'],
    ['港湾灯塔','#337fd9','港蓝机身印着白色船锚，双道白线延伸至翼梢。','#e4f8ff','#ffcc59'],
    ['裂帆警戒','#f5b333','矿黄色翼面刻着交叉镐，黑色警戒带绕过引擎。','#232640','#fff6a3'],
    ['曙光回声','#ee779d','蔷薇色机翼上排着三道波纹，像初次接通的电台。','#fff1d3','#aafff8'],
    ['雷海闪电','#7252ce','紫色机翼被青白闪电划开，翼尖亮起两束电光。','#73ffff','#77faff'],
    ['沉钟铜绿','#21a496','铜绿外壳镶金色钟徽，弧线沿后翼一层层散开。','#ffe092','#ffbc65'],
    ['霜镜冰棱','#b7edff','冰白护甲刻有六角雪花，深蓝棱线在翼根相交。','#18438e','#7af9ff'],
    ['温室新芽','#9dd647','黄绿色舱肩长出叶片，墨绿叶脉沿着翼面舒展。','#174a43','#edff84'],
    ['暗港弯月','#354366','深靛机身缀着金色弯月，一列星光沿双翼排开。','#ffd37c','#ffd37c'],
    ['盐环紫晶','#d8a8fc','淡紫晶壳切出菱形暗纹，翼端往外透出粉色光。','#623792','#ffbcf5'],
    ['双影折光','#29d0dc','左舷青蓝右舷朱红，镜像箭头向两边折返。','#eafaff','#82fbff'],
    ['白冠流火','#e9472d','赤红护甲压住金色火舌，翼尖留着熔炉的余光。','#ffdb72','#ff9d42'],
    ['归航星灯','#f4d896','香槟金双翼嵌入绛红星轨，四芒星指向归途。','#8d2440','#9aefff']
  ].map(([name,color,desc,trim,light])=>({name,color,desc,trim,light}));
  const liveries=Object.freeze(finishes.map(({name,color,desc})=>Object.freeze({name,color,desc})));
  const hues = {drone:aqua,freighter:'#78ffde',station:aqua,scout:vermilion,lancer:'#ff7d52',gunner:gold,
    warden:'#fb679f',mine:'#ff432e',splitter:'#c876ff',carrier:'#ffc344',weaver:'#a880fc',
    leviathan:'#ff6243',citadel:'#ffbc52',oracle:'#e081ff',rock:'#f09e4d',
    pod:'#63ffd5',anchor:'#f071fd',beacon:'#2bfad2',scrap:'#ffb628'};
  const cache = new Map();
  let cachedTexels=0;
  const cacheBudget=8*1024*1024; // 32 MiB of RGBA, independent of device pixel ratio.
  const fx = new Map();
  const kinds = ['pilot', ...Object.keys(hues)];
  const boss = k => k === 'leviathan' || k === 'citadel' || k === 'oracle';
  const shade = (a,b,t) => {
    let s='#';
    for (let i=1;i<6;i+=2) s+=Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0');
    return s;
  };
  const pale = (a,t=.5) => shade(a,'#f4fcff',t);
  const alloy = (a,t=.5) => shade(a,ink,t);
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  function surface(n) {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    return c;
  }
  function paint(ctx, sign=1) {
    const grad = (x,y,u,v,...stops) => {
      const g = ctx.createLinearGradient(x,y,u,v);
      stops.forEach((c,i)=>g.addColorStop(i/(stops.length-1),c));return g;
    };
    const shape = (path,fill,stroke,width=1) => {
      if (fill) { ctx.fillStyle = fill; ctx.fill(path); }
      if (stroke) { ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(path); }
    };
    const path = (p,fill,stroke,width=1) => shape(new Path2D(p),fill,stroke,width);
    const line = (p,c,w=1) => path(p,null,c,w);
    const dot = (x,y,r,c,s,w=1) => {
      const p = new Path2D();p.arc(x,y,r,0,TAU);shape(p,c,s,w);
    };
    const ring = (x,y,r,a,b,c,w=1) => {
      const p = new Path2D(); p.arc(x,y,r,a,b); shape(p,null,c,w);
    };
    const rect = (x,y,w,h,c) => {ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
    const glow = (x,y,r,c,gain=1) => {
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,pale(c,.34));g.addColorStop(.23,c+'a0');g.addColorStop(.54,c+'32');g.addColorStop(1,c+'00');
      ctx.save();ctx.globalAlpha*=gain;ctx.globalCompositeOperation='lighter';rect(x-r,y-r,r*2,r*2,g);ctx.restore();
    };
    // The continuous reflected band is broken by a dark cut and a lit edge.
    const plate = (p,c,x,y,u,v,seam=1.4,shiny=.55) => {
      const face = new Path2D(p);
      const hot = sign<0 ? shiny : shiny*.48;
      const ramp=grad(x,y,u,v,pale(c,hot),c,alloy(c,.17),alloy(c,.48),alloy(c,.16));
      shape(face,ramp,ink,seam);
      ctx.save();ctx.clip(face);ctx.translate(0,.75);
      shape(face,null,pale(c,.85)+'99',.95);ctx.restore();
    };
    const fins=(x,y,w,n,pitch=3,angle=0,c=steel) => {
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      for(let i=0;i<n;i++){rect(0,i*pitch,w,pitch*.62,ink);rect(0,i*pitch,w,pitch*.14,pale(c,.48));}
      ctx.restore();
    };
    const pin=(x,y,r=1.1) => {dot(x,y,r,ink);dot(x-.1,y-.3,r*.62,'#a7bcc4');};
    const core=(x,y,r,c,edges=8) => {
      dot(x,y,r,grad(x-r,y-r,x+r,y+r,'#e5e0cc','#748393',dark,'#324c63'),ink,1.8);
      dot(x,y,r*.87,ink,'#071828',1);
      for(let i=0;i<edges;i++){
        const a=TAU*i/edges;
        ring(x,y,r*.78,a,a+TAU/edges*.76,i%2===0 ? pale(c,.32):alloy(c,.23),r*.093);
      }
      dot(x,y,r*.59,alloy(c,.5),alloy(c,.19),1);
      const g=ctx.createRadialGradient(x-r*.08,y-r*.15,0,x,y,r*.6);
      g.addColorStop(0,'#fffbdc');g.addColorStop(.3,pale(c,.85));g.addColorStop(.63,c);g.addColorStop(1,alloy(c,.7));
      dot(x,y,r*.48,g);glow(x,y,r*1.1,c,.45);
    };
    const nozzle=(x,y,w,h,c) => {
      ctx.save();ctx.translate(x,y);ctx.scale(w/18,h/22);
      plate('M-10 -21L10 -21L8 -12L10 -4L8 0H-8L-10 -4L-8 -12Z','#637580',-10,-10,10,-10,1);
      rect(-8,-11,16,6,ink);rect(-7,-8,14,1.5,'#36596c');
      for (let j=-7;j<=7;j+=3) rect(j,-20,1,7,dark);
      rect(-7.8,-4,15.6,3.7,c);rect(-6.6,-2.9,13.2,2.2,pale(c,.95));glow(0,-1,12,c,.45);
      ctx.restore();
    };
    const e=(x,y,rot,scale,fn) => {ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(scale,scale);fn();ctx.restore();};
    return {ctx,grad,path,line,dot,ring,rect,glow,plate,fins,pin,core,nozzle,e,sign};
  }
  function pair(ctx,fn){
    for (const s of [-1,1]) { ctx.save();ctx.scale(s,1);fn(paint(ctx,s));ctx.restore(); }
  }
  // Paint the flight surfaces before panel gaps, mounting hardware and rivets.
  // The same stencil is used at hangar and combat resolutions.
  function markings(ctx,id,sign,area,face,base,trim){
    const {path,line,ring,dot,grad}=paint(ctx,sign);
    ctx.save();
    ctx.clip(new Path2D(face));
    // The outer wing is largely behind the missile rack. Repeat its pattern on
    // the engine shoulders and the flaps so even a fully loaded ship reads well.
    if(area==='shoulder'){
      ctx.translate(18,-19);
      ctx.transform(.84,0,.16,1,0,0);
    }else if(area==='flap'){
      ctx.translate(47,35);
      ctx.transform(1.42,.82,-.12,.58,0,0);
    }else{
      ctx.translate(39,-12);
      ctx.transform(1.7,1.24,-.03,1,0,0);
    }
    const pigment=grad(0,2,25,37,pale(trim,.14),trim,alloy(trim,.22));
    const pin=pale(base,.86);
    switch(id){
      case 1: // Painted naval identification bars.
        path('M-6 15L44 1V11L-6 25Z M-6 29L44 15V19L-6 33Z',pigment);
        break;
      case 2:
        for(let i=-3;i<4;i++)line('M-6 '+(i*17)+'l55 34',trim,7.8);
        break;
      case 3:
        for(const r of [9,19,28])ring(-3,23,r,-1.52,1.48,pigment,4.8);
        dot(0,23,3,pin);
        break;
      case 4:
        path('M24 -8L3 19L14 17L1 42L35 10L22 11L38 -9Z',pigment);
        path('M25 -7L10 14L18 13L9 31L28 10L19 13Z','#ffffff9c');
        break;
      case 5:
        path('M-6 12Q10 32 38 3V10Q12 41 -6 19Z',pigment);
        line('M-6 23Q12 44 39 15M-6 8Q10 26 39 -2',trim,2.3);
        break;
      case 6:
        path('M-5 5L13 15L25 -5L23 11L35 4L20 24L31 47L14 29L-4 48L8 25Z',pigment);
        line('M-5 -4L14 6L14 14M0 44L14 34L23 39',trim,1.6);
        break;
      case 7:
        path('M28 -4Q3 0 4 31Q32 32 28 -4Z',pigment);
        line('M3 37L23 6M14 19L14 12M11 25L22 21M17 14L22 13',base,2);
        break;
      case 8:
        path('M-8 11L44 26V31L-8 16Z',trim);
        for(let i=0;i<3;i++){
          const x=5+10*i,y=8+3*i;
          path('M'+x+' '+(y-5)+'l1.5 3.5l3.5 1.5l-3.5 1.5l-1.5 4l-1.5 -4l-3.5 -1.5l3.5 -1.5Z',pin);
        }
        break;
      case 9:
        path('M-4 16L12 -5L30 17L13 42Z',pigment);
        path('M3 17L13 4L24 17L13 32Z',base);
        path('M7 17L13 9L19 17L13 25Z',trim);
        line('M-8 10L1 0M23 42L34 25',trim,2.3);
        break;
      case 10:
        path('M-7 -6L18 6V16L-7 4Z M-7 6L21 20L2 44L2 33L11 23L-7 15Z',pigment);
        line('M31 -5V33',ink,4);
        break;
      case 11:
        path('M-4 42L5 -8Q5 27 15 6L16 -9Q31 8 16 27L30 15L21 52Z',pigment);
        path('M4 47L6 14Q12 36 19 16L14 43Z',base);
        break;
      case 12:
        path('M-8 5Q12 -2 44 29L33 32Q12 9 -8 14Z',pigment);
        line('M-8 19Q14 13 36 38',trim,2.2);
        dot(14,15,6,trim);
        path('M14 7L16 13L22 15L16 17L14 23L12 17L6 15L12 13Z',pin);
        break;
    }
    ctx.restore();
  }
  function insignia(ctx,id,base,trim){
    const {path,line,dot,ring}=paint(ctx);
    ctx.save();ctx.translate(0,51);
    path('M-9 -11L0 -9L9 -11L8 7L0 12L-8 7Z',alloy(base,.62),pale(base,.54),.82);
    const bright=pale(trim,.7), lit=pale(base,.64);
    switch(id){
      case 1:
        dot(0,-4.6,1.8,null,bright,1.65);
        line('M0 -3V6M-4 -1H4M-6 1Q0 11 6 1',bright,1.9);
        break;
      case 2:
        line('M-5 -5L5 6M5 -5L-5 6M-6 -1L-5 -5L-1 -6M6 -1L5 -5L1 -6',lit,2);
        break;
      case 3:
        dot(-4,0,1.7,bright);
        for(const r of [5,9])ring(-4,0,r,-.92,.92,bright,2);
        break;
      case 4:
        path('M0 -7H5L0 -1H5L-4 8L-2 2H-5Z',bright);
        break;
      case 5:
        path('M-6 4Q-4 2 -4 -1A4 4 0 0 1 4 -1Q4 2 6 4Z',bright);
        dot(0,6,1.5,bright);
        break;
      case 6:
        for(let i=0;i<3;i++){
          line('M0 -7V7M-2 -5L0 -3L2 -5M-2 5L0 3L2 5',lit,1.4);
          ctx.rotate(PI/3);
        }
        break;
      case 7:
        path('M5 -7Q-8 -5 -4 5Q6 6 5 -7Z',lit);
        line('M-6 7L2 -3',ink,1.45);
        break;
      case 8:
        path('M2 -6A6.6 6.6 0 1 0 6 4Q-4 5 2 -6Z',trim);
        dot(4,-3,1.3,bright);
        break;
      case 9:
        path('M-6 0L0 -7L6 0L0 7Z',lit);
        path('M-3 0L0 -4L3 0L0 4Z',alloy(base,.65));
        break;
      case 10:
        path('M-2 -6L-7 0L-2 5V2H-1V-2H-2Z','#70ffff');
        path('M2 -5L7 0L2 6V2H1V-2H2Z','#ff8062');
        line('M0 -6V6',bright,1.15);
        break;
      case 11:
        path('M0 7Q-8 5 -4 -3Q-1 3 0 -7Q11 5 0 7Z',trim);
        path('M0 5Q-3 4 0 0Q4 4 0 5Z',base);
        break;
      case 12:
        path('M0 -8L2 -2L7 0L2 2L0 8L-2 2L-7 0L-2 -2Z',lit);
        dot(0,0,1.8,trim);
        break;
    }
    ctx.restore();
  }
  function pilot(ctx,v,palette,livery){
    const p=paint(ctx), col=armament[v], finish=finishes[livery];
    const trim=livery?finish.trim:accents[palette];
    const {path,plate,line,grad,rect,glow}=p;
    const white=finish.color;
    path('M0 -99L16 -35L37 5L84 33L91 76L51 70L36 86L0 78L-36 86L-51 70L-91 76L-84 33L-37 5L-16 -35Z',ink,ink,2);
    pair(ctx, ({path,line,plate,pin,rect,nozzle,grad,fins,glow,sign})=>{
      const coat=livery===10&&sign===1?'#ee503b':white;
      const light=livery===10&&sign===1?'#ffb6a0':finish.light;
      const wing='M15 -32L37 -16L87 21L96 48L96 62L84 55L49 36L24 15Z';
      const flap='M48 36L89 62L85 71L55 55Z';
      const shoulder='M18 -12L29 -23L40 1L44 41L36 54L27 38L19 41Z';
      // Spar arm, leading edge and trim tabs.
      plate('M12 -28L27 -14L94 32L97 74L85 83L44 73L32 66L13 28Z',livery?alloy(coat,.38):'#455966',29,8,87,73,2);
      plate(wing,coat,27,-31,56,46);
      if(livery){
        path('M36 -13L86 22L92 34L46 12Z',grad(40,-8,87,43,pale(coat,.32),coat,alloy(coat,.13)));
        path('M34 -16L90 25L92 30L32 -10Z',pale(coat,.46));
        markings(ctx,livery,sign,'wing',wing,coat,trim);
      }else{
        path('M36 -13L86 22L92 34L46 12Z',grad(40,-8,87,43,'#ede9dd','#c6c4bb','#9da9af'));
        path('M34 -16L90 25L92 30L32 -10Z','#fff0d4');
        path('M43 -5L55 3L89 54L74 48Z',grad(44,0,77,45,pale(trim,.12),trim,alloy(trim,.15)));
        line('M43 -4L74 47M57 6L85 49','#ffb668',.75);
      }
      line('M50 -1L54 9L48 15L47 26M73 13L80 30L77 34L83 43M43 15L88 44',ink+'90',.62);
      line('M50 0L54 10M43 16L80 41',white+'91',.52);
      path('M44 32L94 61L85 78L61 66L47 57Z',grad(52,29,82,76,'#1d344c',steel,'#354a61'),ink,1.5);
      path(flap,livery?alloy(coat,sign<0?.07:.17):sign<0?'#dbdac9':'#b0bab8',ink,1);
      if(livery)markings(ctx,livery,sign,'flap',flap,coat,trim);
      line('M64 47L68 61M77 56L79 67',dark,.9);
      if(!livery)path('M69 49L79 55L83 68L74 65Z',alloy(trim,.12));
      line('M51 46L60 53L62 58M65 57L68 65M66 67L74 72',ink,.6);
      line('M81 40L85 44L88 45',dark,.55);
      for(let b=0;b<7;b++)pin(59+b*4.65,8.5+b*3.14,.54);
      path('M85 24L93 28L99 72L95 82L87 72Z',grad(86,35,98,32,coat,livery?pale(coat,.2):'#a1b2b8',dark),ink,1.5);
      if(livery){
        line('M92 52L96 71',light,3.2);
        line('M92 52L96 71',pale(light,.72),1.3);glow(94,64,8,light,.64);
        if(livery===8)line('M35 -13L84 22M89 31L93 54M52 69L83 79',pale(trim,.53),1.42);
      }else{
        line('M95 61L97 71',gold,1.55);glow(95,65,5,'#ffc777',.6);
      }
      pin(54,44);pin(82,63);
      // Cooled engine recess, nacelle shielding, swept vertical stabilizer.
      nozzle(28,98.5,29,30,'#38beff');
      plate('M16 0L32 -8L44 16L46 61L40 78L17 78L12 63Z','#435972',13,19,44,20);
      rect(17,51,20,14,ink);fins(18,52,18,4,3,0,steel);
      plate(shoulder,coat,16,-10,41,-6);
      if(livery)markings(ctx,livery,sign,'shoulder',shoulder,coat,trim);
      else path('M29 -21L35 0L34 31L29 39L26 15Z',grad(27,-15,37,8,'#d5cec1','#878984'));
      line('M24 -15L29 0L35 4L38 21L34 26M22 3L27 23L34 30','#5f6468',.48);
      if(!livery)path('M24 -5L32 -6L36 2L28 2Z',trim);
      path('M21 12L29 17L35 30L33 38L27 36L21 22Z',dark);
      rect(25,20,3,4,'#526369');rect(28,23,3,6,'#75888c');
      line('M21 10L30 16L33 23',white,.65);
      line('M22 6H24M23 8H26M31 9H35','#253142',.46);pin(35,16,.67);
      path('M37 40L40 8L49 51L43 81L38 77L35 57Z',grad(35,40,47,40,coat,livery?alloy(coat,.25):'#4e697f',ink),ink,1);
      line('M41 22L45 56L42 71',pale(coat,.67),1.3);
      line('M18 33L21 44L31 52',aqua,1.5);glow(25,48,7,aqua,.45);
      plate('M17 44L32 45L38 67L38 81H18L15 73Z','#445160',15,49,40,82,.85);
      path('M15 55L35 56L40 67L38 84H17L13 74Z',grad(14,61,39,61,'#657282','#1b2734','#091424','#47566c'),ink,1);
      path('M17 56H32L36 60H20Z',trim);
      rect(20,64,14,12,ink);fins(21,65,12,5,2.2,0,'#4f6979');
      rect(16,80,22,3,trim);pin(19,72,.8);pin(35,73,.8);
      line('M14 68V80M39 68V81M21 86H32','#d3dfec',.65);
      // The same wing mounts carry three different silhouettes.
      if (v===0){
        plate('M53 28L54 -12L58 -39L64 -43L68 -39L67 -10L72 30L64 49L57 45Z','#526573',53,3,70,1,1.3);
        rect(58,-43,8,30,dark);rect(59,-38,2,24,steel);rect(64,-41,1,25,steel);
        rect(60,-35,3,21,col);rect(57,-43,10,4,alloy(trim,.33));rect(58,-44,8,2,pale(col,.87));
        plate('M55 -5L60 -15L68 -8L72 21L68 37L58 30Z',coat,57,2,71,0,1);
        path('M59 -9L62 11L66 16L66 -6L63 -11Z',trim);fins(60,18,8,3,3);glow(62,-42,9,col,.72);
      } else if(v===1) {
        plate('M48 24L49 -5L55 -22L65 -26L77 -5L78 27L67 47L54 43Z','#ab7840',43,0,77,0,1.8);
        path('M55 -22L63 -52L70 -48L76 -22L74 -3L54 -5Z',dark,ink,1.5);
        path('M57 -20L61 -47L64 -49L64 -14L72 -29L71 -12L64 -2Z',gold);
        line('M61 -24L63 -47',livery?'#f5efe1':white,1.75);glow(64,-30,15,col,.58);
        plate('M48 -9L58 -21L57 1L68 10L72 -13L79 -3L78 28L67 38L57 34Z',coat,47,-7,75,17);
        path('M59 -5L65 -16L70 -9L68 12L62 16Z',ink);fins(56,18,16,3);
        line('M63 -5L65 8',col,2.9);glow(65,2,12,col,.62);
      } else {
        plate('M48 -22L61 -31L77 -19L83 16L77 48L60 43L47 28Z',coat,40,-17,76,32,1.6);
        path('M51 -19L62 -28L75 -19L79 7L74 28L56 23L51 10Z',ink);
        for(let i=0;i<3;i++){
          const x=55+i*8;
          const y0=i===1?-35:-25;
          path('M'+(x-2.8)+' 14V'+(y0+10)+'L'+x+' '+y0+'L'+(x+2.8)+' '+(y0+10)+'V14Z',grad(x-3,0,x+3,0,livery?'#f5efe1':white,steel,dark),ink,.8);
          rect(x-2.5,y0+10,5,4,col);rect(x-2,-1,4,10,alloy(col,.3));
        }
        rect(55,12,21,5,alloy(col,.32));line('M57 14H74',pale(col,.68),1.5);glow(65,14,14,col,.45);
      }
    });
    path('M-13 72L0 70L13 72L10 87H-10Z',dark,ink,1.7);p.fins(-7,77,14,4,2.4);
    plate('M0 -99L11 -63L16 -28L22 8L16 71L6 83H-6L-16 71L-22 8L-16 -28L-11 -63Z',white,-23,-11,20,-11,2.1);
    path('M0 -98L-3 -61L-8 -44L-14 -12L-5 -19L0 -51Z',livery?pale(white,.54):'#fffdf0');
    path('M0 -98L5 -60L11 -20L6 -20L1 -53Z',livery===10?'#ee503b':alloy(white,.2));
    if(livery===8)line('M-13 -46L0 -96L13 -46',pale(trim,.5),1.5);
    line('M0 -94V-68M-6 -64H6M-6 -58H6',dark,.7);
    line('M-3 -66L0 -82L3 -66',trim,1.3);
    line('M-2 -77L-4 -71L-4 -64M2 -77L4 -71L4 -64','#57585b',.5);
    p.pin(0,-61,.7);
    // Blue canopy and laminated glass reflections.
    plate('M0 -58Q-15 -37 -15 5L-8 23L0 27L8 23L15 5Q15 -37 0 -58Z',steel,-16,-30,15,4,1.5);
    path('M0 -52Q-13 -29 -12 2L-7 15L7 15L12 2Q13 -29 0 -52Z',grad(-12,-39,13,-6,'#a4d2ea','#274460','#14293e','#07131f','#194d67'),ink,1.8);
    path('M0 -49Q-9 -33 -10 -12L-7 -17L-1 -30Z','#c6f9fe39');
    line('M-7 -31L0 -35L7 -31M-10 -19L0 -26L10 -19M0 -52V-35','#17202d',1.45);
    line('M-7 -30L0 -34L6 -31M-10 -18L0 -25L7 -20','#cbbd98',.47);
    line('M-10 1Q-10 -23 -2 -42M-7 -29L-2 -41',pale(aqua,.59),1.4);
    line('M-10 -8Q0 -18 10 -8M-11 1L-4 8H4L11 1',dark,1.1);
    line('M-7 16H7',col,2);glow(0,17,10,col,.35);
    path('M-11 24L0 29L11 24L9 65L0 82L-9 65Z',grad(-12,37,11,37,steel,dark,'#354e64'),ink,1);
    if(livery)insignia(ctx,livery,white,trim);
    else{
      path('M-11 37L0 43L11 37L8 59L0 64L-8 59Z',alloy(white,.16));
      path('M-8 42L0 46L8 42L0 56Z',trim);
      path('M0 50L-2 46H2Z',white);
      line('M-6 57H6M-4 59H4',dark,.8);
    }
    p.fins(-5,65,10,3,3);rect(-1.3,31,2.6,8,col);
  }


  // Service ships are built from high-visibility rescue panels and insulated bays.
  function service(ctx,k){
    const {path,line,plate,core,rect,dot,ring,grad,glow,e}=paint(ctx);
    const c=hues[k];
    if(k==='drone'){
      pair(ctx,({plate,nozzle,line,glow})=>{
        plate('M8 -4L34 -28L79 -91L100 -47L86 32L52 75L34 54L44 30L15 14Z',white,32,-35,95,7,5);
        plate('M50 -8L77 -58L80 6L61 35L47 27Z','#168696',52,0,88,-3,4);
        nozzle(65,63,26,24,c);line('M67 -27L57 9',c,6);glow(60,-4,23,c);
      });
      plate('M0 -55L31 -20L41 25L0 70L-41 25L-31 -20Z',steel,-35,-7,23,17,4);
      core(0,0,35,c,6);return;
    }
    if(k==='freighter'){
      plate('M-26 -76L-17 -98L14 -98L27 -76L37 -28L34 69L21 83H-21L-34 69L-37 -28Z','#8aa6a6',-30,-54,39,-38,2);
      pair(ctx,({plate,nozzle,path,line,rect,pin,fins})=>{
        nozzle(55,98,30,42,c);
        plate('M18 -50L38 -60L72 -35L75 59L66 74H37L19 46Z',steel,17,33,76,37,2.3);
        plate('M35 -74L56 -86L67 -78L75 -38L69 -29L30 -39Z',white,33,-65,70,-56,1.9);
        rect(38,-69,27,8,'#de792f');rect(56,-58,9,10,dark);rect(56,-57,7,4,c);
        for(let i=0;i<3;i++){
          const y=-32+31*i;
          plate('M31 '+y+'h35l8 6v17l-7 5H31l-4 -7v-16Z',i!==1?'#e18b3d':'#e2d9c4',28,y,70,y+21,2);
          rect(38,y+4,22,20,i!==1?'#8c502f':'#198784');
          for(let j=0;j<3;j++)rect(40+j*7,y+5,3,18,i!==1?'#dc8c42':'#64bcac');
          line('M33 '+y+'v25M65 '+y+'v25',dark,1.5);pin(70,y+14,2.2);
        }
        fins(46,61,15,3,2.6);
      });
      path('M-17 -92H17L22 -73L15 -68H-15L-22 -73Z',grad(-17,-92,17,-72,'#275868',dark,ink),ink,2);
      line('M-18 -78H18',c,3);
      plate('M-12 -57L12 -57L19 -35L18 70L0 88L-18 70L-19 -35Z',white,-16,-7,20,-2,1.8);
      rect(-12,-32,24,47,'#126b6a');rect(-4,-22,8,28,white);rect(-11,-12,22,8,white);
      core(0,38,13,c,6);line('M-12 66H12',steel,3);return;
    }
    // Four repeated docking towers flank the orbital ring.
    dot(0,0,94,'#18334455',ink,6);
    dot(0,0,91,null,steel,2);
    dot(0,0,83,null,'#536374',13);
    dot(0,0,67,null,dark,18);
    for(let i=0;i<32;i++){
      let a=TAU*i/32;
      ring(0,0,84,a+.018,a+.177,i%4===1?'#c77137':i%2===0?'#d5dbd0':'#aabacf',9);
      ring(0,0,67,a+.012,a+.104,c,1.9);
      if((i%2)===0)ring(0,0,72,a+.05,a+.18,steel,4);
      e(0,0,a,1,()=>{
        if(i%4===0){
          plate('M-9 -83H9L5 -14H-5Z','#798c9a',-8,-61,9,-64,1.8);
          rect(-3,-70,6,39,ink);rect(-1,-71,2,36,c);
        }
        if(i%8===0){
          plate('M-15 -92L-9 -99H9L15 -92L18 -70L12 -58H-12L-18 -70Z',white,-18,-88,13,-72,2);
          rect(-13,-82,26,7,dark);rect(-10,-81,20,2,c);rect(-9,-68,18,5,'#ed882f');
          glow(0,-82,18,c,.6);
        } else if(i%4===2){
          plate('M-20 -93H20L25 -84L19 -68H-19L-25 -84Z','#8296a6',-21,-93,20,-64,2);
          rect(-14,-87,28,8,dark);rect(-13,-84,26,3,gold);
        }
      });
    }
    core(0,0,29,c,12);
  }

  function foe(ctx,k){
    const p=paint(ctx), c=hues[k];
    const {plate,path,line,grad,dot,rect,core,glow,e}=p;
    if(k==='mine'){
      for(let i=0;i<8;i++) e(0,0,i*PI/4,i%2===0?1:.87,()=>{
        plate('M-18 -43L-16 -64L0 -99L16 -64L18 -43Z','#d65728',-19,-74,19,-70,4);
        line('M0 -93V-60',pale(c,.7),3);rect(-10,-65,20,6,ink);glow(0,-77,14,c,.6);
      });
      dot(0,0,53,'#442638',ink,5);core(0,0,46,c,8);return;
    }
    if(k==='scout'){
      pair(ctx,({plate,path,line,nozzle,glow})=>{
        plate('M13 -19L41 -51L72 -49L99 13L95 69L67 49L58 22L17 42Z','#891c1f',16,-28,95,33,4);
        plate('M19 -14L50 -47L69 -43L91 20L76 39L63 8L21 16Z','#fc6a34',35,-26,76,42,2.5);
        path('M36 -23L61 -31L69 1L58 -2Z',ink);line('M48 -24L63 -11',pale(c,.67),3.5);
        nozzle(57,61,22,29,c);glow(80,20,18,c,.7);
      });
      plate('M0 -86L32 -35L45 28L18 60H-18L-45 28L-32 -35Z','#d8452e',-31,-34,39,-17,4);
      path('M0 -81L-14 -15L0 -34L14 -15Z','#ffc896');
      path('M-35 -13L0 5L35 -13L23 8L0 24L-23 8Z',ink);
      line('M-29 -7L0 9L29 -7','#fff79e',5);glow(0,8,32,gold,.84);p.nozzle(0,78,27,29,c);return;
    }
    if(k==='lancer'){
      pair(ctx,({plate,line,nozzle,fins,glow})=>{
        plate('M12 2L43 -52L37 21L51 74L38 97L13 57Z','#c04527',13,-22,45,10,2.6);
        line('M25 3L37 -34L30 18L40 60','#ffc676',3);fins(32,54,12,4,4,-.23);
        nozzle(22,85,15,29,c);glow(34,-27,13,c,.5);
      });
      plate('M0 -99L12 -47L25 -5L19 40L0 77L-19 40L-25 -5L-12 -47Z','#d95334',-19,-50,22,-37,2.4);
      path('M0 -96L-5 -22L0 -10L5 -22Z','#ffffe1');line('M0 -80V0','#ffd277',3);
      path('M-18 9L0 -15L18 9L0 41Z',ink);path('M-11 9L0 -6L11 9L0 30Z',pale(c,.54));glow(0,9,28,c,.8);return;
    }
    if(k==='gunner'){
      pair(ctx,({plate,rect,nozzle,fins,glow})=>{
        plate('M12 -39L29 -65L34 -95L49 -95L55 -58L73 -36L79 33L58 62L12 46Z','#956132',20,-8,77,-12,3);
        rect(34,-98,16,63,ink);rect(38,-94,5,47,c);rect(32,-97,20,9,'#f0c782');
        plate('M25 -50L43 -63L68 -39L74 3L53 24L21 7Z','#d79945',30,-48,66,11,2.6);
        rect(32,-44,10,39,alloy(c,.6));rect(34,-38,4,29,c);glow(40,-82,18,c,.7);
        fins(48,29,15,4,4);nozzle(40,74,28,36,c);
      });
      plate('M0 -57L26 -36L39 26L19 73L0 82L-19 73L-39 26L-26 -36Z','#97512e',-36,-30,27,36,3);
      core(0,0,29,c,6);line('M-14 46L0 60L14 46','#ffdea5',4);p.nozzle(0,98,27,31,c);return;
    }
    if(k==='splitter'){
      pair(ctx,({plate,path,line,nozzle,glow})=>{
        plate('M2 -17L45 -77L71 -70L98 -11L75 44L46 81L14 43L21 13Z','#793b9f',19,-52,87,53,4);
        plate('M23 -16L45 -68L65 -65L90 -6L77 0L57 -11L47 21L28 22Z','#c891e3',29,-37,83,-14,3);
        path('M67 -47L82 -15L64 -22L56 -36Z',ink);
        line('M47 -58L32 -19L38 22L60 47',pale(c,.73),4);glow(42,-2,24,c,.7);
        nozzle(46,65,22,27,c);
      });
      plate('M0 -57L23 -14L15 30L0 63L-15 30L-23 -14Z','#4d2855',-23,-12,17,9,2.2);
      line('M0 -50V51',pale(c,.73),5);core(0,0,22,c,6);return;
    }
    if(k==='warden'){
      pair(ctx,({plate,path,line,nozzle,fins,glow})=>{
        plate('M0 -69L56 -59L96 -22L100 35L68 17L54 9L0 13Z','#973a4c',2,-50,89,18,3.7);
        plate('M0 -75L53 -62L90 -27L98 13L61 -12L0 -23Z','#d74852',13,-69,66,-8,3);
        path('M2 -51L51 -42L86 -13L84 -4L47 -27L2 -37Z',ink);
        line('M1 -43L46 -35L81 -13',pale(c,.78),4.5);glow(48,-35,18,c,.66);
        plate('M16 6L52 3L81 38L61 70L23 58Z','#69415a',23,4,71,47,3);
        fins(37,19,26,5,5,.45);nozzle(39,73,26,25,c);
      });
      plate('M0 -59L24 -24L35 17L14 57L0 76L-14 57L-35 17L-24 -24Z','#bb2c4d',-33,4,31,0,3);
      core(0,1,28,c,7);return;
    }
    if(k==='carrier'){
      plate('M-36 -72L0 -96L36 -72L64 -39L61 53L14 82H-14L-61 53L-64 -39Z','#85643f',-45,-30,49,25,3.7);
      pair(ctx,({plate,line,rect,nozzle,glow,fins})=>{
        plate('M24 -48L61 -69L85 -49L89 42L71 68L30 46Z','#d69847',27,-39,78,54,3.8);
        rect(39,-42,34,81,ink);
        for(let i=-1;i<=1;i++){
          const y=i*26;
          rect(43,y-10,26,19,'#573d36');rect(47,y-7,17,5,c);
          line('M48 '+(y+4)+'h14','#b79756',2.7);glow(54,y-3,14,c,.62);
        }
        nozzle(56,77,23,25,c);fins(13,-44,17,3,4);
      });
      plate('M0 -77L24 -44L22 56L0 77L-22 56L-24 -44Z','#ce6325',-22,12,21,12,2.6);
      core(0,-7,21,c,6);p.fins(-13,20,26,5,5);p.nozzle(0,99,29,31,c);return;
    }
    // Weaver • broad concave wings folding round a suspended lens.
    pair(ctx,({plate,path,line,nozzle,glow})=>{
      plate('M13 -12Q55 -9 81 -91L99 -56L90 -3L61 25L49 58L17 83L29 26L18 16Z','#5c56ab',23,-58,78,59,3);
      path('M37 -8L77 -45L90 -68L76 -18L45 9L36 46L21 69L29 14Z',ink);
      line('M38 12Q75 -13 87 -51M31 24L26 57',pale(c,.53),4);
      line('M42 0L53 -13',c,5);glow(40,0,23,c,.64);nozzle(53,47,14,21,c);
    });
    plate('M0 -57L15 -29L42 3L24 27L0 52L-24 27L-42 3L-15 -29Z','#4d437c',-34,-30,25,19,3.2);
    core(0,-2,27,c,6);
  }


  function dreadnought(ctx,k,n,side){
    const p=paint(ctx), c=hues[k];
    const {plate,core,path,line,fins,glow,e,rect,ring,dot,nozzle}=p;
    const open=n-1;
    const damaged=(x,y,f) => e(x,y,f,1,()=>{
      path('M-11 -7L-4 0L-6 4L3 1L8 10L2 -2L-2 -2L-3 -6Z','#33172d',ink,1.1);
      line('M-8 -5L-3 0L-4 2L2 0L6 6',pale(c,.61),1.05);
      line('M-1 0L-2 5L-6 7',c,.78);glow(-1,0,8,c,.66);
    });
    const torch=(x,y,r) => {
      dot(x,y,r,ink,steel,.85);ring(x,y,r*.65,-2.9,1.9,alloy(c,.22),r*.42);
      dot(x,y,r*.3,pale(c,.7));glow(x,y,r*1.6,c,.46);
    };
    if(k==='leviathan'){
      if(side){
        const red = '#ae422c';
        plate('M21 -12L35 -40L51 -44L74 -83L81 -38L90 8L84 52L62 76L46 66L31 33Z','#54404a',28,-34,75,55,2);
        plate('M29 -12Q55 -41 74 -82L71 -34L58 -6L36 13Z',red,32,-17,70,-42,1.7);
        path('M49 -27L63 -54L64 -38L49 -14Z','#ff792d');
        line('M54 -31L65 -51','#ffe6b4',1.4);glow(58,-40,11,c,.85);
        for(let i=0;i<4;i++){
          e(34+i*4, -24+i*17, -.28 +i*.13,1-i*.047,()=>{
            plate('M0 0L31 -24L48 -19L57 -3L43 15L22 20L4 17Z',i%2===0?'#b64730':'#913126',13,-29,43,17,1.8);
            path('M7 -1L37 -18L48 -6L35 3L22 4Z','#d85728');
            path('M6 7L38 -8L47 -3L37 7L25 10Z',ink);
            line('M14 6L39 -3',pale(c,.47),1.8);fins(35,6,8,3,2,-.75);glow(30,1,12,c,.53);
          });
        }
        plate('M51 42L86 31L81 60L65 80L51 69Z','#813927',51,41,82,54,2);
        nozzle(66,85,23,24,c);core(60,10,12,c,5);
        line('M58 49L66 66L75 60L79 41M63 49L67 58L73 54',dark,1.6);
        for(let j=0;j<4;j++)torch(78,30-16*j,2.1);
        line('M35 11L49 34M40 -18L52 -28','#ffc28e',1.15);
        if(open) damaged(68,-25,-.3);
        if(open>1) damaged(66,36,1.4);
      } else {
        plate('M0 -96L39 -63L52 15L37 59L16 86H-16L-37 59L-52 15L-39 -63Z','#7a4840',-37,-3,36,-3,3);
        pair(ctx,({plate,path,line,glow,fins,nozzle})=>{
          plate('M0 -93L22 -77L32 -45L21 -21L7 -36Z','#d45938',0,-87,27,-38);
          path('M8 -77L21 -61L27 -42L13 -52Z',ink);line('M12 -68L22 -50',gold,2.7);glow(18,-59,13,c);
          plate('M17 21L41 22L36 55L23 69L17 46Z','#e49a55',15,23,37,54);
          fins(23,31,10,5,3);nozzle(19,91,21,24,c);
        });
        core(0,0,37,c,12);line('M-10 48L0 72L10 48','#ffac55',3);
        pair(ctx,({line,path,pin,plate})=>{
          plate('M3 -85L15 -73L23 -47L8 -60Z','#6a2824',3,-88,16,-65,1);
          line('M7 -78L17 -59',pale(c,.38),1.5);
          path('M36 -61L47 -41L48 -10L41 -23L27 -32Z','#392329',ink,1);
          line('M35 -52L41 -33L35 -38',gold,2);
          line('M31 48L23 61L21 55',dark,1);pin(25,57,.8);
        });
        if(open>1) damaged(4,-52,.31);
      }
    }else if(k==='citadel'){
      if(side){
        plate('M21 -50L51 -81L85 -63L96 -22L93 46L67 72L39 65L19 31Z','#67626c',28,-27,89,38,2.4);
        for(let f=0;f<2;f++)e(37+f*23,0,0,1,()=>{
          plate('M-9 -70L-5 -93L9 -93L12 -72L15 -39L-11 -29Z','#ad8150',-13,-80,14,-80,1.9);
          rect(-4,-94,8,32,ink);rect(-2,-90,3.5,23,c);rect(-9,-78,20,4,'#92682f');
          glow(0,-83,12,c,.82);
        });
        plate('M28 -43L58 -62L85 -49L95 -23L87 20L65 33L29 20Z','#bc8b48',29,-56,82,32,2);
        path('M47 -43L68 -54L84 -45L89 -27L83 -16L61 -26L42 -30Z','#ffc972');
        path('M49 -25L77 -14L84 -22L82 -8L72 -1L49 -13Z',ink);
        line('M55 -17L75 -9',gold,2.8);glow(64,-15,15,c,.52);
        core(54,4,16,c,6);
        line('M45 -39L66 -48L81 -43L83 -35L74 -40L60 -39L55 -35Z',dark,1);
        line('M47 -36L67 -44L81 -40','#ffeecc',1.3);
        rect(62,-36,10,4,ink);rect(63,-35,7,1.6,c);
        torch(77,5,5.4);torch(74,14,3.1);torch(80,13,2.1);
        line('M43 24L67 32L80 21',ink,2.7);line('M52 25L65 29',pale(c,.6),1.8);
        if(open)damaged(64,-25,.42);
        plate('M35 23L63 39L85 25L87 51L66 76L46 61Z','#a77a46',40,22,72,72,2);
        fins(52,42,20,5,3.1,.17);nozzle(61,87,28,23,c);
        if(open>1)damaged(81,42,.7);
      } else {
        plate('M-25 -73L0 -80L25 -73L53 -33L45 48L16 81H-16L-45 48L-53 -33Z','#554451',-35,-49,48,-5,2);
        plate('M-17 -73H17L21 -33H-21Z','#bb8841',-15,-55,24,-54);
        fins(-13,-66,26,5,3.7);core(0,0,37,c,8);
        plate('M-28 32L0 44L28 32L17 72H-17Z','#ac794c',-24,32,19,78);
        rect(-10,49,20,12,ink);rect(-9,50,18,3,gold);nozzle(0,94,26,26,c);
        pair(ctx,({plate,path,line,fins})=>{
          plate('M21 -58L42 -36L45 -8L33 -25L18 -35Z','#916f4d',21,-66,39,-17,1.6);
          fins(24,-46,12,5,2.5,.62);
          path('M41 8L37 31L20 47L37 17Z',ink);
          line('M39 15L36 26L27 38',pale(c,.3),1.6);
        });
        if(open>1)damaged(11,53,.51);
      }
    }else{
      if(side){
        plate('M17 -14Q59 -28 38 -84Q86 -64 93 -15Q103 47 36 78Q56 33 24 17Z','#654291',19,-82,71,59,2.4);
        path('M52 -66Q102 -6 52 65Q80 -9 45 -44Z','#221935',ink,1.4);
        line('M58 -55Q91 -8 58 52',pale(c,.42),2.3);
        line('M70 -48Q97 2 67 47',c,1.6);
        for (let i=-2;i<=2;i++) {
          e(75-i*i*6, i*25, i*.255,1,()=>{
            plate('M-4 -13L7 -20L22 -8L17 10L0 18L-5 7Z',i%2===0?'#ae97da':'#8562b2',-3,-16,19,16,1.7);
            path('M5 -9L14 -6L11 6L4 5Z',ink);line('M7 -7L9 2',c,2);
          });
        }
        core(60,0,12,c,6);glow(60,0,19,c,.6);nozzle(43,77,15,22,c);
        for(let a of [-1,1]){
          torch(59,32*a,5.2);
          line('M56 '+(a*22)+'l7 '+(a*4)+' 3 '+(a*7)+' 8 '+(a*8),pale(c,.5),1.3);
          line('M77 '+(a*30)+'l5 '+(a*4)+' 4 '+(-a*7),ink,1.25);
        }
        if(open)damaged(72,41,.4);
        if(open>1)damaged(82,-22,.3);
      }else{
        plate('M0 -97L20 -61L28 -36L55 -18L55 18L27 36L0 91L-27 36L-55 18L-55 -18L-28 -36L-20 -61Z','#443450',-28,-12,50,18,1.8);
        pair(ctx,({plate,line,glow})=>{
          plate('M0 -96L20 -59L21 -35L8 -26L3 -47Z','#ad78c8',0,-62,21,-68);
          plate('M1 88L26 38L11 31L5 48Z','#9f80c7',0,62,21,66);
          line('M7 -66L12 -40M16 41L8 59',c,2.4);
          glow(11,-47,16,c,.7);
        });
        core(0,0,39,c,13);nozzle(0,94,18,23,c);
        pair(ctx,({plate,line})=>{
          plate('M0 -86L8 -63L1 -45L-1 -54Z','#8078a4',1,-65,8,-64,.8);
          plate('M11 41L22 38L9 75L4 72Z','#786b99',7,42,16,46,1.5);
          line('M11 42L9 63',pale(c,.55),1.25);
        });
      }
    }
    if(!side) {
      // Core shutters progressively recoil. Broken struts and exposed conduits
      // distinguish the emergency phase even on a monochrome display.
      const pieces = k==='leviathan'?6:k==='citadel'?4:8;
      for(let i=0;i<pieces;i++){
        let a=(i+.5)*TAU/pieces;
        e(0,0,a,1,()=>{
          const y=-open*9.75;
          if (open>0){
            line('M-3 -42V-29M3 -42V-29',ink,2.6);
            line('M-3 -42V-29M3 -42V-29',c,1.24);
            glow(0,-39,9,c,.62);
          }
          if (open===2 && !(i%2))return;
          e(0,y,0,pieces===8?.91:1,()=>{
            plate('M-13 -34L0 -39L14 -35L9 -19L0 -11L-8 -18Z',alloy(c,.48),-5,-38,11,-20,1.1);
            path('M-11 -32L-2 -35L11 -32L6 -28L-5 -28Z',alloy(c,.23));
            line('M-8 -31L0 -34L9 -31',pale(c,.38),1.25);
            line('M-5 -25L0 -17L6 -25',ink,2);dot(0,-24,1.8,c);
          });
        });
      }
      if(open){
        for(let i=0;i<6;i++)ring(0,0,28+open*2,i*PI/3,i*PI/3+.63,pale(c,.64),1.8);
        glow(0,0,46,c,.33*open);
      }
    }
  }
  function objective(ctx,k){
    const p=paint(ctx), c=hues[k];
    const {plate,core,path,line,fins,glow,e,rect,ring,dot,grad}=p;
    if(k==='pod'){
      plate('M-27 -96H27L53 -57V67L34 96H-34L-53 67V-57Z',white,-45,-60,53,-43,4);
      path('M0 -72Q-40 -72 -41 -42L-36 27Q0 42 36 27L41 -42Q40 -72 0 -72Z',
        grad(-27,-59,28,17,'#b5fffd','#22728a',dark,ink),ink,4);
      path('M-11 -72L-21 -36L-28 -28L-30 -57Z','#a6feee8c');
      rect(-7,-43,14,46,'#a7ffe8');rect(-23,-27,46,14,'#a7ffe8');
      glow(0,-19,39,c,.5);
      pair(ctx,({plate,rect,line})=>{
        plate('M39 -56H58L74 -7L67 72L51 82L39 48Z','#428779',42,-9,72,-19,3);
        rect(48,-13,15,55,ink);rect(51,-7,8,43,c);line('M43 -39L52 -47L64 -21',pale(c,.72),2.8);
      });
      path('M-46 42L0 52L46 42L36 75H-36Z','#15856d',dark,3);
      rect(-28,55,56,11,ink);rect(-22,58,44,5,c);glow(0,60,23,c,.72);
      p.nozzle(0,98,30,21,c);
    }else if(k==='beacon'){
      // Distinct split antenna over a suspended, cyan navigation lens.
      plate('M-25 -68L0 -99L25 -68L15 -14H-15Z',white,-23,-72,25,-70,3);
      rect(-6,-78,12,39,ink);rect(-3,-72,6,28,c);
      plate('M-21 19H21L34 70L15 94H-15L-34 70Z','#385a64',-26,41,25,44,3);
      fins(-16,44,32,5,6);line('M-15 83H15',pale(c,.46),4);
      for(const a of [-1,1]){
        ctx.save();ctx.scale(a,1);
        plate('M22 -11L50 -18L80 -32L95 -13L83 28L38 18L21 16Z','#5b968f',20,-12,72,28,3);
        line('M25 -4L54 -7L83 -17M36 7L73 12',ink,4);
        plate('M47 -34L61 -44L71 -71L91 -62L78 -29L62 -17Z',white,48,-64,81,-35,2.7);
        line('M66 -49L75 -62',c,6);glow(72,-54,22,c,.83);
        ring(0,0,58,-.47,.54,c,5.5);ring(0,0,76,-.34,.33,'#b7ffff',3.8);
        ctx.restore();
      }
      core(0,0,37,c,8);
    }else if(k==='scrap'){
      // Exposed amber battery, bent spar and sheared thermal blanket.
      plate('M-90 -18L-61 -71L-42 -44L-21 -85L8 -64L16 -48L44 -38L83 -6L59 53L20 55L-4 80L-45 75L-35 38Z','#6a6972',-38,-77,24,70,3.2);
      path('M-97 -15L-57 -54L-56 -32L-27 -34L-42 18L-80 24Z','#d48539',ink,3.5);
      line('M-76 7L-49 -27M-83 -2L-61 -31',dark,5);
      plate('M10 33L47 -53L83 -24L43 50Z','#c0b4a9',25,-34,70,-14,3.5);
      fins(53,-37,19,4,7,.43);rect(-2,68,15,11,c);dot(-85,38,6,steel);dot(88,29,5,c);
      e(-4,1,.35,1,()=>{
        plate('M-30 -56H29L38 -33V35L21 51H-29L-38 36V-34Z','#e7ad53',-40,-30,34,-6,4.2);
        rect(-25,-33,50,66,ink);rect(-19,-27,39,54,'#7c3c1c');
        for(let i=-1;i<=1;i++)rect(-14,i*16-5,28,10,pale(c,.39));
        line('M-16 -46H15M-15 44H15',ink,3.8);glow(0,-1,49,c,.69);
      });
      path('M58 47L99 28L86 63L65 75Z',grad(60,55,94,63,white,steel,dark),ink,3);
      path('M47 -64L59 -93L79 -65L65 -52Z',grad(51,-79,66,-51,steel,dark),ink,3);
    }else if(k==='anchor'){
      // Inverted cruciform pylons: hostile base emplacements have no exhaust.
      for(let i=0;i<4;i++)e(0,0,i*PI/2,1,()=>{
        plate('M-24 -25L-24 -42L-34 -53L-16 -91L0 -99L14 -91L34 -53L24 -42L24 -25Z','#864da0',-32,-74,24,-57,3.7);
        path('M-13 -85L0 -94L13 -85L18 -58L0 -38L-18 -58Z',ink);
        path('M0 -87L11 -62L0 -49L-11 -62Z',c);line('M0 -82V-60','#ffefe8',3.8);
        glow(0,-65,26,c,.76);line('M-23 -52L0 -31L23 -52','#ffdec7',3.4);
        plate('M28 -28L34 -46L54 -53L47 -30L38 -21Z','#b76a63',29,-29,55,-49,3);
        ring(0,0,63,.45,1.13,'#b04699',4);
      });
      core(0,0,37,c,4);dot(0,0,9,'#faebdc');
    }
  }
  function asteroid(ctx){
    const {path,grad,dot,ring}=paint(ctx);
    const outline='M-84 -51L-59 -88L-22 -96L17 -83L45 -86L82 -59L97 -24L83 10L92 41L66 65L43 88L6 94L-45 82L-66 51L-91 23L-98 -12Z';
    const shape=new Path2D(outline);
    path(outline,grad(-48,-69,67,64,'#bcb2a2','#777577','#444558','#252b3d','#101628'),ink,3);
    ctx.save();ctx.clip(shape);
    let z=38247;
    const noise=()=>((z=z*16807%2147483647)/2147483647);
    for(let i=0;i<94;i++){
      const x=noise()*195-97,y=noise()*195-97,r=2+noise()*noise()*23;
      const a=noise()*TAU;
      path('M'+x+' '+y+'l'+(r*Math.sin(a))+' '+r+' '+(r*Math.cos(a))+' '+(-r*1.4)+'Z',noise()>.6?'#d1b59334':'#14172b44');
    }
    for(let [x,y,r] of [[-33,-29,25],[-54,14,11],[31,1,19],[-1,53,18],[54,-31,8],[16,-72,9]]){
      dot(x,y,r,grad(x-r,y-r,x+r,y+r,'#1a1a2799','#22253233','#a09d9a55'));
      ring(x,y,r,.1,2.5,'#b5b2a977',2.4);
    }
    ctx.restore();
  }


  // A 25% margin leaves clearance for antialiasing and banked surfaces.
  function weather(ctx,dim){
    const id='scratches'+dim;
    if(!fx.has(id)){
      const tile=surface(dim),g=tile.getContext('2d');
      let seed=11517;
      const rng=()=>((seed=seed*16807%2147483647)/2147483647);
      g.scale(dim/250,dim/250);
      for(let j=0;j<2150;j++){
        let a=rng()*238+6,b=rng()*234+8,s=rng();
        g.fillStyle=s>.45?'#09152757':'#ffeac34a';
        g.fillRect(a,b,rng()*.72+.16,rng()*.35+.21);
        if(j%17===0){
          g.fillStyle='#17142d6b';
          g.fillRect(a,b,.43,s*4+.72);
          g.fillStyle='#f1e6cba0';
          g.fillRect(a+.42,b+.2,.26,s*3.6+.48);
        }
      }
      fx.set(id,tile);
    }
    ctx.save();ctx.resetTransform();ctx.globalCompositeOperation='source-atop';
    ctx.drawImage(fx.get(id),0,0);
    ctx.restore();
  }
  function sprite(k,px,v,palette,phase,section=0,livery=0) {
    const id=k+'@'+px+'-'+v+palette+phase+section+'-'+livery;
    const hit=cache.get(id);
    if(hit)return hit;
    const raster=px<190?px*2:px;
    const base=surface(raster), g=base.getContext('2d');
    g.setTransform(raster/250,0,0,raster/250,raster/2,raster/2);
    g.lineJoin='round';g.lineCap='round';
    if(k==='pilot')pilot(g,v,palette,livery);
    else if(k==='rock')asteroid(g);
    else if(k==='drone'||k==='station'||k==='freighter')service(g,k);
    else if(k==='pod'||k==='beacon'||k==='anchor'||k==='scrap')objective(g,k);
    else if(boss(k))dreadnought(g,k,phase,section);
    else foe(g,k);
    if(k==='pilot'||boss(k)||k==='freighter')weather(g,raster);
    let image=base;
    if(px<raster){
      image=surface(px);
      const h=image.getContext('2d');h.imageSmoothingQuality='high';h.drawImage(base,0,0,px,px);
    }
    while(cachedTexels+px*px>cacheBudget&&cache.size){
      const oldest=cache.keys().next().value;
      cachedTexels-=cache.get(oldest).width**2;cache.delete(oldest);
    }
    cache.set(id,image);cachedTexels+=px*px;
    return image;
  }
  function effect(c,mode='lamp'){
    const id=c+mode;
    if(fx.has(id))return fx.get(id);
    const image=surface(128),g=image.getContext('2d'), p=paint(g);
    g.translate(64,64);g.lineJoin='round';
    if(mode==='exhaust'){
      g.translate(0,-56);
      g.save();g.scale(.61,1.36);p.glow(0,18,64,c,.63);g.restore();
      p.path('M-35 1Q-20 39 -22 45Q-14 65 -18 73L-9 71L-6 114L0 120L6 114L9 71L17 93L16 63Q17 45 35 1Z',
        p.grad(0,0,0,117,pale(c,.72)+'d8',c+'bb',c+'47',c+'00'));
      p.path('M-26 0L-21 19L-15 32L-17 42L-8 54L0 105L7 55L13 48L12 37L21 18L26 0Z',
        p.grad(0,0,0,107,'#ffffff',pale(c,.72)+'cb',c+'35',c+'00'));
      p.path('M-14 0L-5 20L-9 30L0 57L9 30L5 20L14 0Z',p.grad(0,0,0,57,'#ffffff','#ffffffae','#ffffff00'));
      p.path('M-11 34L-6 33L-1 83L-7 57Z M10 35L5 33L3 64Z M1 55L4 62L-2 108Z',
        p.grad(0,25,0,100,'#f1ffff9a',c+'77',c+'00'));
      p.glow(0,9,42,c,.74);
    }else if(mode==='shield'){
      const g2=g.createRadialGradient(0,0,29,0,0,62);
      g2.addColorStop(0,c+'00');g2.addColorStop(.9,c+'28');g2.addColorStop(1,c+'65');
      p.dot(0,0,61,g2,c+'77',1.2);
      for(let i=0;i<12;i++)p.ring(0,0,58,i*PI/6,i*PI/6+.42,pale(c,.65),1.2);
    }else if(mode==='elite'){
      p.path('M-33 -9L-15 -4L0 -17L15 -4L33 -9L22 6L0 2L-22 6Z',ink,ink,4);
      p.path('M-30 -6L-11 -1L-16 3L-23 1Z M30 -6L11 -1L16 3L23 1Z',c);
      p.path('M0 -14L9 -5L0 4L-9 -5Z',pale(c,.35),'#ffe7b4',1.4);
      p.path('M0 -10L4 -5L0 0L-4 -5Z',ink);
    }else if(mode==='iris'){
      for(let i=0;i<3;i++){
        const a=i*TAU/3;
        p.ring(0,0,53,a,a+1.13,c,2.2);
        p.ring(0,0,53,a+1.19,a+1.3,pale(c,.92),3);
        p.ring(0,0,34,-a+.24,-a+1.7,c,3.3);
        p.ring(0,0,38,-a+.24,-a+1.03,pale(c,.68),1.4);
      }
    } else p.glow(0,0,63,c);
    fx.set(id,image);return image;
  }
  function beam(ctx,jet,x,y,w,h) {ctx.drawImage(jet,x-w*.5,y-h*.12,w,h);}
  function lamp(ctx,c,x,y,d){ctx.drawImage(effect(c),x-d/2,y-d/2,d,d);}
  const jets={
    pilot:[28,95,47,78],freighter:[55,95,38,37],drone:[65,61,48,45],
    scout:[57,60,36,42],lancer:[22,84,28,76],gunner:[40,74,38,35],splitter:[46,64,32,58],
    warden:[39,72,42,46],carrier:[56,76,41,32],weaver:[53,47,25,40],
    leviathan:[66,85,35,50],citadel:[61,86,42,42],oracle:[43,77,27,42]
  };
  const sizes={pilot:166,freighter:192,station:292,drone:76,rock:144};
  const scaleFor={drone:.98,warden:.98,scout:.99,gunner:1.015,carrier:1.01,mine:.99,rock:1.015,
    pod:1.013,beacon:1.023,anchor:.99};
  const phaseSizes={leviathan:[1.042,1,.967],citadel:[1.028,.982,.924],oracle:[1.03,.982,.944]};
  function choose(k,px){
    if(px>255&&k==='pilot')return 768;
    if(px>332)return 640;
    if(px>115&&!boss(k)&&k!=='station')return 320;
    return sizes[k]|| (boss(k)?448:112);
  }
  const finishId=id=>Number.isInteger(id)&&id>0&&id<finishes.length?id:0;
  function draw(ctx,kind,x,y,size,rotation=0,t=0,opts={}){
    if(!(size>0)|| !ctx)return;
    const k=Object.prototype.hasOwnProperty.call(hues,kind)||kind==='pilot'?kind:'scout', isBoss=boss(k), isPilot=k==='pilot';
    const v=isPilot?clamp(opts.variant|0,0,2):0;
    const livery=isPilot?finishId(opts.livery):0;
    const palette=isPilot&&!livery?clamp(opts.palette|0,0,5):0;
    const phase=isBoss?clamp(opts.phase|0,1,3):1;
    const bank=clamp(Number(opts.bank)||0,-1,1), hit=clamp(Number(opts.hit)||0,0,1);
    const c=isPilot?armament[v]:hues[k], engines=isPilot?'#46c7ff':c;
    const thrust=opts.thrust==null ? .57 : clamp(opts.thrust,0,1);
    const dim=choose(k,size), image=sprite(k,dim,v,palette,phase,0,livery);
    const pulse=.5+.5*Math.sin(t*(isBoss?(3+phase):5));
    const wobble=.88+.1*Math.sin(t*37)+.045*Math.sin(t*51);
    const jet=jets[k];
    ctx.save();
    ctx.translate(x,y);ctx.rotate(rotation);
    const s=size/200*(isBoss?phaseSizes[k][phase-1]:scaleFor[k]||1);
    // No translation on roll: world centre and reticle are always coincident.
    ctx.transform(s*(1-.125*Math.abs(bank)),s*bank*.024,-s*bank*.043,s,0,0);
    if(jet&&thrust>.001&&!isBoss){
      const flame=effect(engines,'exhaust'),len=jet[3]*(.28+1.35*thrust)*wobble;
      beam(ctx,flame,-jet[0],jet[1],jet[2],len*(1+bank*.32));
      beam(ctx,flame,jet[0],jet[1],jet[2],len*(1-bank*.32));
      if(isPilot){
        for(const dx of [-1,1]) {
          const x=jet[0]*dx;
          lamp(ctx,engines,x,97,29+thrust*24);
          lamp(ctx,engines,x+Math.sin(t*20+dx)*1.25,99+len*.28,9+thrust*7);
        }
      }
      if(k==='scout'||k==='gunner'||k==='carrier')
        beam(ctx,flame,0,k==='scout'?76:94,jet[2]*.86,len*.95);
    }
    if(isBoss){
      const wing=sprite(k,dim,0,0,phase,1);
      for(const side of [-1,1]){
        ctx.save();ctx.scale(side,1);
        ctx.translate(21+(phase-1)*4,0);ctx.rotate((pulse-.5)*.105+(phase-1)*.085);ctx.translate(-21,0);
        if(thrust>.001)beam(ctx,effect(engines,'exhaust'),jet[0],jet[1],jet[2],jet[3]*(.3+thrust*1.25)*wobble);
        ctx.drawImage(wing,-125,-125,250,250);ctx.restore();
      }
      if(thrust>.001&&k!=='leviathan')beam(ctx,effect(engines,'exhaust'),0,94,jet[2]*.78,jet[3]*(.38+thrust)*wobble);
    }
    ctx.drawImage(image,-125,-125,250,250);
    if(isPilot){
      lamp(ctx,c,0,16,14+pulse*9);
      const mount=v===0?62:v===1?64:66, muzzle=v===0?-42:v===1?-28:-10;
      for (const side of [-1,1])lamp(ctx,c,mount*side,muzzle,13+(v===1?19:6)*pulse);
    }else if(k!=='rock'){
      const d=isBoss?28+phase*11:k==='mine'?51:k==='pod'?25:37;
      lamp(ctx,c,0,k==='freighter'?38:k==='scout'?9:k==='pod'?-19:0,d*(.74+.43*pulse));
      if(k==='anchor'){
        ctx.save();ctx.rotate(t*1.65);
        ctx.drawImage(effect(c,'iris'),-83,-83,166,166);ctx.restore();
      }
      if(isBoss){
        ctx.save();ctx.rotate((k==='oracle'?-1:1)*t*(.22+phase*.56));
        ctx.drawImage(effect(c,'iris'),-46,-46,92,92);ctx.restore();
      }
    }
    if(opts.elite&&!isBoss){
      ctx.save(); ctx.rotate(-rotation);
      ctx.drawImage(effect(gold,'elite'),-99,-209,198,198);ctx.restore();
    }
    if(opts.shield){
      ctx.save();ctx.rotate(t*.26);ctx.drawImage(effect(engines,'shield'),-133,-133,266,266);ctx.restore();
    }
    if(hit>0){
      ctx.globalAlpha*=hit*.95;
      lamp(ctx,'#ffdcaa',0,0,270);lamp(ctx,'#ffffff',0,0,121);
    }
    ctx.restore();
  }
  function prewarm(names=kinds,opts={}) {
    const queue=[...new Set(names)].filter(k=>kinds.includes(k));
    const id=finishId(opts.livery),variant=clamp(opts.variant|0,0,2);
    const palette=id?0:clamp(opts.palette|0,0,5);
    let canceled=false;
    const step=()=>{
      if(canceled||!queue.length)return;
      const k=queue.shift(),size=choose(k,100);
      if(k==='pilot')sprite(k,size,variant,palette,1,0,id);
      else sprite(k,size,0,0,1);
      if(boss(k))sprite(k,size,0,0,1,1);
      if(queue.length)requestAnimationFrame(step);
    };
    requestAnimationFrame(step);return ()=>{canceled=true;};
  }
  window.AstraHulls=Object.freeze({draw,prewarm,liveries});

})();
