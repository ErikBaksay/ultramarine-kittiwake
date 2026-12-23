"use strict";

// Time of day, night lighting, water, weather and wildlife over the painted terrain.
function createAtmosphere(paths, worldWidth, worldHeight) {
  const clamp = (x,lo=0,hi=1) => Math.max(lo,Math.min(hi,x));
  const smooth = x => { const t = clamp(x); return t*t*(3-2*t); };
  const cycle = 440;  // Seconds for a full day at automatic speed.

  // The artwork is painted at golden hour. Every other mood multiplies it down.
  const moods = [
    //  t,   hour,  red,  green, blue, lights, aurora
    [0.00, 14.4, 1.00, 1.00, 1.00, 0.00, 0.00],
    [0.20, 15.4, 1.00, 0.97, 0.98, 0.12, 0.00],
    [0.29, 16.2, 0.80, 0.70, 0.86, 0.55, 0.00],
    [0.37, 17.1, 0.44, 0.50, 0.80, 0.90, 0.22],
    [0.46, 18.8, 0.27, 0.35, 0.60, 1.00, 1.00],
    [0.76, 29.6, 0.26, 0.33, 0.58, 1.00, 1.00],
    [0.85, 32.1, 0.50, 0.50, 0.78, 0.80, 0.12],
    [0.92, 33.2, 0.92, 0.74, 0.80, 0.35, 0.00],
    [1.00, 38.4, 1.00, 1.00, 1.00, 0.00, 0.00]
  ];
  const fixed = {golden:0.12, dusk:0.335, night:0.6};
  let time = 0.335, seconds = 0, setting = "auto";
  let hour = 16, red = 1, green = 1, blue = 1, lights = 0, aurora = 0, snowfall = 0;

  function blendMood() {
    let i = 1;
    while (moods[i][0] < time) i++;
    const a = moods[i-1], b = moods[i], k = (time-a[0])/(b[0]-a[0]);
    [hour,red,green,blue,lights,aurora] = [1,2,3,4,5,6].map(n => a[n]+(b[n]-a[n])*k);
  }

  function step(dt) {
    seconds += dt;
    if (setting === "auto") time = (time+dt/cycle)%1;
    else {
      // Take the short way round, so a chosen light arrives within a couple of seconds.
      const gap = ((fixed[setting]-time)%1+1.5)%1-0.5;
      time = (time+clamp(gap,-dt*0.2,dt*0.2)+1)%1;
    }
    blendMood();
    snowfall = smooth(0.5+0.75*Math.sin(seconds/43+2.6)+0.4*Math.sin(seconds/17));
  }

  // Small procedural textures.
  function texture(width,height,shade) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext("2d"), image = c.createImageData(width,height);
    for (let y=0, i=0; y<height; y++) for (let x=0; x<width; x++, i+=4) {
      const [r,g,b,a] = shade(x/width,y/height);
      image.data[i] = r; image.data[i+1] = g; image.data[i+2] = b; image.data[i+3] = clamp(a)*255;
    }
    c.putImageData(image,0,0);
    return canvas;
  }
  const hash = (x,y,seed) => {
    const n = Math.sin(x*127.1+y*311.7+seed*74.7)*43758.5453;
    return n-Math.floor(n);
  };
  function noise(x,y,period,seed) {
    const gx = Math.floor(x*period), gy = Math.floor(y*period);
    const fx = smooth(x*period-gx), fy = smooth(y*period-gy);
    const v = (i,j) => hash((gx+i)%period,(gy+j)%period,seed);
    return (v(0,0)*(1-fx)+v(1,0)*fx)*(1-fy)+(v(0,1)*(1-fx)+v(1,1)*fx)*fy;
  }
  const ripple = seed => texture(256,256,(x,y) => {
    // Long, low crests rather than round cells.
    const n = noise(x,y*2%1,8,seed)*0.45+noise(x,y*3%1,17,seed+3)*0.35+noise(x,y*2%1,37,seed+5)*0.2;
    const ridge = 1-Math.abs(2*n-1);
    return [196,232,255,ridge**9*(0.35+0.9*noise(x,y,5,seed+9))];
  });
  const rippleA = ripple(1), rippleB = ripple(8);
  const beam = texture(192,256,(x,y) => {
    const dx = (x-0.5)*0.75, dy = 1.02-y, d = Math.hypot(dx,dy);
    const angle = Math.atan2(dx,dy);
    const twin = Math.exp(-(((angle-0.1)/0.19)**2))+Math.exp(-(((angle+0.1)/0.19)**2));
    return [255,238,205,twin*0.95*smooth(d*9)*(1-smooth((d-0.12)/0.86))];
  });
  const pool = texture(96,96,(x,y) => {
    const d = Math.hypot(x-0.5,y-0.5)*2;
    return [255,184,104,(1-smooth(d))*(1-d*0.45)];
  });
  const halo = color => texture(64,64,(x,y) => {
    const d = Math.hypot(x-0.5,y-0.5)*2;
    return [...color,clamp((1-d)**2.6*0.8+(1-smooth(d*5)))];
  });
  const halos = {
    lamp:halo([255,205,130]), red:halo([255,44,22]), white:halo([255,246,222]),
    gold:halo([255,196,88]), cyan:halo([110,255,232]), soft:halo([255,255,255]),
    puff:texture(64,64,(x,y) => {
      const d = Math.hypot(x-0.5,y-0.5)*2;
      return [246,250,255,(1-smooth(d*1.05))*(0.62+0.5*noise(x,y,5,31))];
    })
  };
  const curtain = texture(512,160,(x,y) => {
    const fold = noise(x,0.1,6,5)*0.6+noise(x,0.3,19,6)*0.4;
    const base = 0.66+0.2*Math.sin(x*Math.PI*4)*noise(x,0.6,3,9);
    const above = base-y;
    const edge = above<0 ? Math.exp(-((above/0.05)**2)) : Math.exp(-above*3.1);
    const k = clamp(above*1.9);
    const fade = smooth(x*5)*smooth((1-x)*5)*smooth(y*7)*smooth((1-y)*7);
    return [60+130*k,255-165*k,150+95*k,edge*(0.22+1.15*fold**1.5)*fade];
  });
  const cloud = texture(256,256,(x,y) => {
    const n = noise(x,y,3,20)*0.5+noise(x,y,7,21)*0.3+noise(x,y,15,22)*0.2;
    const d = Math.hypot(x-0.5,y-0.5)*2;
    return [226,235,255,smooth((n-0.32)*2.1)*(1-smooth(d))];
  });

  const image = src => {
    const item = new Image();
    item.decoding = "async";
    item.src = src;
    return item;
  };
  const water = image("assets/water.webp");
  const ready = item => item.complete && item.naturalWidth>0;

  // Window light is baked at half terrain resolution. Dark tiles have no file.
  const glowColumns = 16, glowRows = 10;
  const glowTiles = new Set([3,4,17,18,19,20,29,30,31,32,33,34,35,36,37,38,39,40,45,46,47,50,51,52,53,54,55,56,57,58,59,60,61,62,67,68,69,70,73,74,75,76,77,78,79,81,82,83,84,85,88,89,90,91,92,93,94,95,97,98,99,100,101,102,103,104,105,106,107,108,109,110,112,121,122,123,124,126,127,137,138,153]);
  const glowImages = new Map();
  const visibleGlow = [];
  function findGlow({x,y,w,h}) {
    const tw = worldWidth/glowColumns, th = worldHeight/glowRows;
    visibleGlow.length = 0;
    const wanted = new Set();
    for (let row=Math.floor(y/th-0.4); row<=Math.floor((y+h)/th+0.4); row++) {
      for (let col=Math.floor(x/tw-0.4); col<=Math.floor((x+w)/tw+0.4); col++) {
        const id = row*glowColumns+col;
        if (row<0 || col<0 || col>=glowColumns || row>=glowRows || !glowTiles.has(id)) continue;
        wanted.add(id);
        if (!glowImages.has(id)) glowImages.set(id,image(`assets/glow/${id}.webp`));
        if (ready(glowImages.get(id))) visibleGlow.push({image:glowImages.get(id),x:col*tw,y:row*th,w:tw,h:th});
      }
    }
    if (glowImages.size > 40) for (const id of glowImages.keys()) if (!wanted.has(id)) glowImages.delete(id);
  }

  // Street lamps follow the wider town roads and the suspension bridge.
  const lamps = [];
  for (const path of paths) {
    let left = 40, side = 1;
    for (let i=1; i<path.length; i++) {
      const [x,y,width,bare=0] = path[i-1], [ex,ey] = path[i];
      const span = Math.hypot(ex-x,ey-y);
      while (left < span) {
        const px = x+(ex-x)*left/span, py = y+(ey-y)*left/span;
        const ox = px/3.6, oy = py/3.6;
        const town = ox>885 && ox<1215 && oy>385 && oy<655;
        const village = ox>85 && ox<300 && oy>170 && oy<292;
        if (bare>0.9 || ((town || village) && width>14.9)) {
          lamps.push({x:px-(ey-y)/span*side*(width*0.86), y:py+(ex-x)/span*side*(width*0.86)});
          side = -side;
        }
        left += 88;
      }
      left -= span;
    }
  }
  // Junctions can place two lamps on the same corner.
  for (let i=lamps.length-1; i>0; i--) {
    if (lamps.some((lamp,j) => j<i && Math.hypot(lamp.x-lamps[i].x,lamp.y-lamps[i].y)<44)) lamps.splice(i,1);
  }

  // Harbour lights sweep the fjord after dark.
  const beacons = [[769,505,0.55,0],[902,411,-0.42,2.1],[155,294,0.48,1.2]].map(([x,y,rate,phase]) => ({x:x*3.6,y:y*3.6,rate,phase}));
  function sweep(c,view,alpha) {
    for (const {x,y,rate,phase} of beacons) {
      if (!inView(view,x,y,620)) continue;
      for (const half of [0,Math.PI]) {
        c.save();
        c.translate(x,y);
        c.rotate(seconds*rate+phase+half);
        c.globalAlpha = clamp(alpha*lights);
        c.drawImage(beam,-120,-640,240,650);
        c.restore();
      }
    }
  }

  function buffer() {
    const canvas = document.createElement("canvas");
    return {canvas, c:canvas.getContext("2d")};
  }
  function fit({canvas,c},target,share) {
    const width = Math.ceil(target.width*share), height = Math.ceil(target.height*share);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    c.resetTransform();
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }
  const sea = buffer(), light = buffer();

  function drawCurtains(c,{x,y,w,h},strength) {
    // Bands drift across the region a little faster than the ground, like light from above.
    for (let row=Math.floor(y/330)-1; row<=Math.floor((y+h)/330)+1; row++) {
      const offset = (seconds*(7+3*hash(row,2,1))+hash(row,1,4)*900)%1150;
      for (let col=Math.floor((x-offset)/1150)-1; col<=Math.floor((x+w-offset)/1150); col++) {
        const pulse = 0.55+0.45*Math.sin(seconds*0.31+row*2.1+col*1.3);
        c.globalAlpha = strength*pulse;
        c.save();
        c.translate(col*1150+offset,row*330+40*Math.sin(seconds*0.13+row));
        c.rotate(-0.12+0.1*Math.sin(row*3.7+seconds*0.05));
        c.drawImage(curtain,0,0,1080,360);
        c.restore();
      }
    }
    c.globalAlpha = 1;
  }

  function tile(c,source,size,{x,y,w,h},dx,dy) {
    const left = Math.floor((x-dx)/size)*size+dx, top = Math.floor((y-dy)/size)*size+dy;
    for (let py=top; py<y+h; py+=size) for (let px=left; px<x+w; px+=size) c.drawImage(source,px,py,size+0.5,size+0.5);
  }

  function drawWater(ctx,view) {
    if (!ready(water)) return;
    const {x,y,w,h,zoom} = view, share = 0.5;
    const pass = (paint,alpha,mode) => {
      const {canvas,c} = sea;
      fit(sea,ctx.canvas,share);
      c.clearRect(0,0,canvas.width,canvas.height);
      const z = zoom*share;
      c.setTransform(z,0,0,z,-x*z,-y*z);
      paint(c);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "destination-in";
      c.drawImage(water,0,0,worldWidth,worldHeight);
      ctx.save();
      ctx.resetTransform();
      ctx.globalCompositeOperation = mode;
      ctx.globalAlpha = alpha;
      ctx.drawImage(canvas,0,0,ctx.canvas.width,ctx.canvas.height);
      ctx.restore();
    };
    pass(c => {
      tile(c,rippleA,118,view,seconds*3.2,seconds*1.7);
      c.globalCompositeOperation = "destination-in";
      // One stretched layer drifts against the other so glints appear and vanish.
      const cover = buffer2();
      cover.c.setTransform(c.getTransform());
      tile(cover.c,rippleB,167,view,-seconds*2.6,seconds*2.9);
      c.resetTransform();
      c.drawImage(cover.canvas,0,0);
      c.setTransform(zoom*share,0,0,zoom*share,-x*zoom*share,-y*zoom*share);
    },0.34+0.2*(1-lights),"lighter");
  }
  const cover = buffer();
  function buffer2() {
    fit(cover,{width:sea.canvas.width,height:sea.canvas.height},1);
    cover.c.clearRect(0,0,cover.canvas.width,cover.canvas.height);
    return cover;
  }

  // Aurora on the fjord is added after the darkness so it glows.
  function drawReflection(ctx,view) {
    if (aurora<0.03 || !ready(water)) return;
    const {x,y,zoom} = view, z = zoom*0.4;
    const {canvas,c} = sea;
    fit(sea,ctx.canvas,0.4);
    c.clearRect(0,0,canvas.width,canvas.height);
    c.setTransform(z,0,0,z,-x*z,-y*z);
    c.globalCompositeOperation = "lighter";
    drawCurtains(c,view,1);
    c.globalCompositeOperation = "destination-out";
    c.globalAlpha = 0.75;
    tile(c,rippleB,120,view,seconds*2.2,seconds*4);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "destination-in";
    c.drawImage(water,0,0,worldWidth,worldHeight);
    ctx.save();
    ctx.resetTransform();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.95*aurora;
    ctx.drawImage(canvas,0,0,ctx.canvas.width,ctx.canvas.height);
    ctx.restore();
  }

  const inView = ({x,y,w,h},px,py,margin) => px>x-margin && py>y-margin && px<x+w+margin && py<y+h+margin;

  // Lights are {x, y, angle?, size, power}. An angle makes a headlight beam.
  function drawLight(ctx,view,sources) {
    if (lights > 0.02) findGlow(view);
    if (Math.min(red,green,blue)>0.985 && lights<0.02) return;
    const {x,y,zoom} = view, share = 0.3, z = zoom*share;
    const {canvas,c} = light;
    fit(light,ctx.canvas,share);
    const flash = 1-0.12*snowfall;
    c.fillStyle = `rgb(${red*flash*255},${green*flash*255},${blue*255})`;
    c.fillRect(0,0,canvas.width,canvas.height);
    c.setTransform(z,0,0,z,-x*z,-y*z);
    c.globalCompositeOperation = "lighter";
    if (aurora > 0.03) drawCurtains(c,view,0.5*aurora);
    c.globalAlpha = 0.9*lights;
    for (const item of visibleGlow) c.drawImage(item.image,item.x,item.y,item.w,item.h);
    c.globalAlpha = 0.62*lights;
    for (const lamp of lamps) if (inView(view,lamp.x,lamp.y,60)) c.drawImage(pool,lamp.x-58,lamp.y-58,116,116);
    for (const source of sources) {
      if (!inView(view,source.x,source.y,source.size)) continue;
      c.globalAlpha = clamp(source.power*(source.always ? 1 : lights));
      if (source.angle === undefined) {
        c.drawImage(pool,source.x-source.size,source.y-source.size,source.size*2,source.size*2);
      } else {
        c.save();
        c.translate(source.x,source.y);
        c.rotate(source.angle);
        c.drawImage(beam,-source.size*0.375,-source.size-9,source.size*0.75,source.size);
        c.restore();
      }
    }
    sweep(c,view,0.85);
    ctx.save();
    ctx.resetTransform();
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(canvas,0,0,ctx.canvas.width,ctx.canvas.height);
    ctx.restore();
  }

  function glint(ctx,name,x,y,size,alpha=1) {
    ctx.globalAlpha = clamp(alpha);
    ctx.drawImage(halos[name],x-size,y-size,size*2,size*2);
  }

  function drawGlow(ctx,view,sources) {
    drawReflection(ctx,view);
    if (lights < 0.02) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = lights*0.8;
    for (const item of visibleGlow) ctx.drawImage(item.image,item.x,item.y,item.w,item.h);
    sweep(ctx,view,0.2+0.14*snowfall);
    for (const {x,y,rate,phase} of beacons) {
      if (inView(view,x,y,60)) glint(ctx,"white",x,y,17+9*Math.abs(Math.cos(seconds*rate+phase)),lights);
    }
    for (const lamp of lamps) if (inView(view,lamp.x,lamp.y,20)) glint(ctx,"lamp",lamp.x,lamp.y,11,lights*0.8);
    for (const source of sources) {
      if (source.angle === undefined || !inView(view,source.x,source.y,source.size)) continue;
      ctx.save();
      ctx.translate(source.x,source.y);
      ctx.rotate(source.angle);
      ctx.globalAlpha = clamp((0.13+0.12*snowfall)*source.power*lights);
      ctx.drawImage(beam,-source.size*0.375,-source.size-9,source.size*0.75,source.size);
      ctx.restore();
    }
    ctx.restore();
  }

  // Kittiwakes circle over the fjord and drift with the camera's neighbourhood.
  const haunts = [[640,430],[800,560],[330,520],[210,470],[120,330],[560,520],[900,430],[60,560],[420,560],[720,600]]
    .map(([x,y]) => [x*3.6,y*3.6]);
  const gulls = Array.from({length:9}, (_,i) => ({
    phase:i*2.4, radius:46+hash(i,3,2)*110, rate:(0.2+hash(i,5,2)*0.16)*(i%4 ? 1 : -1), flap:hash(i,8,1)*9, size:0.8+hash(i,2,7)*0.35
  }));
  let flock = 0;
  function drawGulls(ctx,view) {
    const cx = view.x+view.w/2, cy = view.y+view.h/2;
    const away = ([x,y]) => Math.hypot(x-cx,y-cy);
    if (away(haunts[flock]) > view.w*1.1) haunts.forEach((spot,i) => { if (away(spot)<away(haunts[flock])) flock = i; });
    const [hx,hy] = haunts[flock], shade = 0.35+0.65*Math.max(red*0.8,1-lights);
    for (const gull of gulls) {
      const a = gull.phase+seconds*gull.rate;
      const wobble = 1+0.25*Math.sin(seconds*0.23+gull.phase);
      const x = hx+Math.cos(a)*gull.radius*wobble*1.5+30*Math.sin(seconds*0.11);
      const y = hy+Math.sin(a)*gull.radius*wobble;
      if (!inView(view,x,y,60)) continue;
      const vx = -Math.sin(a)*1.5*Math.sign(gull.rate), vy = Math.cos(a)*Math.sign(gull.rate);
      const beat = Math.sin(seconds*0.9+gull.phase)>0.1 ? Math.sin(seconds*9+gull.flap) : 0.25;
      const span = (7.2+beat*1.5)*gull.size;
      for (const shadow of [true,false]) {
        ctx.save();
        ctx.translate(x+(shadow ? 17 : 0),y+(shadow ? 26 : 0));
        ctx.rotate(Math.atan2(vx,-vy));
        ctx.globalAlpha = shadow ? 0.2 : 1;
        ctx.lineCap = "round";
        ctx.strokeStyle = shadow ? "#06121e" : `rgb(${214*shade},${224*shade},${240*shade})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-span,2.2+beat*1.4);
        ctx.quadraticCurveTo(-span*0.45,-2.4,0,0);
        ctx.quadraticCurveTo(span*0.45,-2.4,span,2.2+beat*1.4);
        ctx.stroke();
        ctx.fillStyle = shadow ? "#06121e" : `rgb(${250*shade},${252*shade},${255*shade})`;
        ctx.beginPath();
        ctx.ellipse(0,0.8,1.3,3.6,0,0,Math.PI*2);
        ctx.fill();
        if (!shadow) {
          ctx.fillStyle = "#141a24";
          for (const side of [-1,1]) { ctx.beginPath(); ctx.arc(side*span,2.2+beat*1.4,0.95,0,7); ctx.fill(); }
        }
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  const flakes = Array.from({length:340}, (_,i) => ({x:hash(i,1,1), y:hash(i,2,1), z:0.35+hash(i,3,1)**2*1.35, sway:hash(i,4,1)*6}));
  const clouds = Array.from({length:9}, (_,i) => ({x:hash(i,1,9), y:hash(i,2,9), size:330+hash(i,3,9)*420, turn:hash(i,4,9)*6}));

  function drawSky(ctx,view,detail=1) {
    const {x,y,w,h,zoom} = view;
    drawGulls(ctx,view);
    const bright = 0.3+0.7*(red+green+blue)/3;
    // Low cloud slides over the ground at its own depth.
    ctx.save();
    const wrapW = w+1100, wrapH = h+1000;
    for (const item of clouds) {
      const cx = x-550+(((item.x*wrapW-x*1.22+seconds*6)%wrapW)+wrapW)%wrapW;
      const cy = y-500+(((item.y*wrapH-y*1.22+seconds*2)%wrapH)+wrapH)%wrapH;
      ctx.globalAlpha = (0.05+0.17*snowfall)*bright;
      ctx.drawImage(cloud,cx-item.size/2,cy-item.size*0.32,item.size,item.size*0.64);
    }
    ctx.restore();
    if (snowfall < 0.02) return;
    ctx.save();
    ctx.resetTransform();
    const {width,height} = ctx.canvas, unit = Math.max(width,height)/1280;
    const count = Math.round(flakes.length*snowfall*detail);
    for (let i=0; i<count; i++) {
      const f = flakes[i];
      const px = f.x*width-x*zoom*f.z*0.85+seconds*(26+30*f.z)*unit+Math.sin(seconds*1.3+f.sway)*12*unit;
      const py = f.y*height-y*zoom*f.z*0.85+seconds*(38+58*f.z)*unit;
      const size = (1.5+f.z*2.7)*unit;
      ctx.globalAlpha = (0.38+0.4*bright)*(f.z>1.1 ? 0.55 : 0.9);
      ctx.drawImage(halos.soft,((px%width)+width)%width-size,((py%height)+height)%height-size,size*2,size*2);
    }
    ctx.restore();
  }

  blendMood();
  return {
    step, glint, drawWater, drawLight, drawGlow, drawSky,
    set(next) { setting = next; },
    jump(value) { time = value; blendMood(); },
    get lights() { return lights; },
    get aurora() { return aurora; },
    get snowfall() { return snowfall; },
    get seconds() { return seconds; },
    get clock() {
      const minutes = Math.floor(hour*60/5)*5;
      return String(Math.floor(minutes/60)%24).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
    },
    get weather() {
      if (snowfall > 0.62) return "Snowfall";
      if (snowfall > 0.12) return "Light snow";
      return aurora > 0.5 ? "Northern lights" : "Clear";
    }
  };
}
