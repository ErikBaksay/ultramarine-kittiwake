"use strict";

const network = createRoads(paths);
const traffic = createTraffic(paths);
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d", {alpha:false});
const speed = document.querySelector("#speed");
const map = document.querySelector("#map");
const slideLabel = document.querySelector("#slide");
const district = document.querySelector("small");
const overview = new Image(), coupe = new Image();
overview.src = "assets/overview.webp";
coupe.src = "assets/coupe.webp";

const keys = new Set();
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const dt = 1 / 60;
const car = {};
let dirty = true, exploringMap = false;
const tracks = Array.from({length:900}, () => ({}));
const powder = Array.from({length:100}, () => ({}));
let trail = 0, flake = 0;

function reset(x=600*scale, y=500*scale, angle=Math.PI/2) {
  keys.clear();
  dirty = true;
  Object.assign(car, {x, y, vx:0, vy:0, angle, steer:0, shoulder:false});
  slideLabel.hidden = true;
  car.sliding = car.assisted = false;
  trail = flake = 0;
  for (const p of powder) p.life = 0;
}
reset();
function toggleMap() {
  exploringMap = !exploringMap;
  document.body.classList.toggle("mapping", exploringMap);
  map.textContent = exploringMap ? "Back" : "Map";
  keys.clear();
  dirty = true;
}
map.onclick = toggleMap;
document.querySelector("#reset").onclick = () => {
  if (exploringMap) toggleMap();
  reset();
};

function mapSize() {
  return Math.min(canvas.width,canvas.height);
}

canvas.onclick = e => {
  if (!exploringMap) return;
  const size = mapSize();
  const x = (e.offsetX/canvas.clientWidth - 0.5)*canvas.width/size + 0.5;
  const y = (e.offsetY/canvas.clientHeight - 0.5)*canvas.height/size + 0.5;
  const point = network.nearest(x*worldSize,y*worldSize);
  if (point.distance > worldSize*0.04) return;
  toggleMap();
  reset(point.x,point.y,point.angle);
};

addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (e.repeat) return;
  if (e.code === "KeyR") document.querySelector("#reset").click();
  if (e.code === "KeyM" || (exploringMap && e.code === "Escape")) toggleMap();
  keys.add(e.code);
});
addEventListener("keyup", e => keys.delete(e.code));
for (const button of document.querySelectorAll("[data-key]")) {
  button.onpointerdown = e => {
    button.setPointerCapture(e.pointerId);
    button.classList.add("down");
    keys.add(button.dataset.key);
  };
  button.onlostpointercapture = () => {
    button.classList.remove("down");
    keys.delete(button.dataset.key);
  };
}
addEventListener("blur", () => keys.clear());

function step() {
  if (exploringMap) return;
  traffic.step(dt);
  dirty = true;
  const turn = Number(keys.has("ArrowRight") || keys.has("KeyD"))
             - Number(keys.has("ArrowLeft") || keys.has("KeyA"));
  const pedal = Number(keys.has("ArrowUp") || keys.has("KeyW"))
              - Number(keys.has("ArrowDown") || keys.has("KeyS"));
  if (!pedal && !car.vx && !car.vy && !powder.some(p => p.life > 0)) {
    car.steer = 0;
    return;
  }
  drive(car, turn, pedal, keys.has("Space"), dt);
  network.constrain(car);
  const s = Math.sin(car.angle), c = Math.cos(car.angle);
  const forward = car.vx*s - car.vy*c;
  slideLabel.hidden = !car.sliding;

  for (const p of powder) {
    if (p.life > 0) {
      p.life -= dt;
      p.x += p.dx*dt;
      p.y += p.dy*dt;
    }
  }
  if (Math.abs(forward) < 1) return;
  const x = car.x-s*8, y = car.y+c*8;
  const prev = tracks[(trail+tracks.length-1)%tracks.length];
  const spray = car.sliding || car.shoulder;
  if (!trail || (x-prev.x)**2 + (y-prev.y)**2 > 4) {
    const mark = tracks[trail++ % tracks.length];
    Object.assign(mark, {x,y,dx:c*4,dy:s*4,join:trail>1 && (x-prev.x)**2+(y-prev.y)**2<64});
  }
  if (spray || (pedal && Math.random()<0.18)) {
    const sign = Math.random()<0.5 ? -1 : 1;
    const p = powder[flake++ % powder.length];
    Object.assign(p, {x:x+sign*c*5, y:y+sign*s*5, dx:sign*c*15-s*forward,
      dy:sign*s*15+c*forward, life:0.55, size:(spray ? 5 : 2)*Math.random()+1});
  }
}

function resize() {
  dirty = true;
  const scale = Math.min(devicePixelRatio, 1600/innerWidth, 1200/innerHeight);
  canvas.width = Math.round(innerWidth*scale);
  canvas.height = Math.round(innerHeight*scale);
}
addEventListener("resize", resize);
resize();

// Use the overview while approaching tiles decode. One extra pixel on each
// side of a tile prevents filtering seams at fractional camera positions.
const tiles = new Map();
function terrain(x,y,w,h) {
  const size = worldSize/3;
  const bleed = size/1152;
  for (let i=0; i<9; i++) {
    const left = (i%3)*size, top = Math.floor(i/3)*size;
    if (left>x+w+180 || top>y+h+180 || left+size<x-180 || top+size<y-180) {
      tiles.delete(i);
      continue;
    }
    let tile = tiles.get(i);
    if (!tile) {
      tile = new Image();
      tile.src = 'assets/coast/' + i + '.webp';
      tiles.set(i,tile);
    }
    if (tile.complete && tile.naturalWidth) {
      ctx.drawImage(tile,left-bleed,top-bleed,size+2*bleed,size+2*bleed);
    } else {
      ctx.drawImage(overview,left/scale,top/scale,418,418,left,top,size,size);
    }
  }
}

function locationName(x,y) {
  if (y<404) return x<600 ? "Pine Pass" : "Lake Runa";
  if (y<680 && x<1060) return "River Valley";
  if (x<540) return y>950 ? "Lighthouse Point" : "Old Town";
  if (y>807) return x<754 ? "Ferry Landing" : "South Harbour";
  return "East Cliffs";
}

function render() {
  const {width:w, height:h} = canvas;
  const place = exploringMap ? "Select a road to travel" : locationName(car.x/scale, car.y/scale);
  if (district.textContent !== place) district.textContent = place;
  if (exploringMap) {
    const size = mapSize();
    ctx.resetTransform();
    ctx.fillStyle = "#162032";
    ctx.fillRect(0,0,w,h);
    ctx.translate((w-size)/2,(h-size)/2);
    ctx.drawImage(overview,0,0,size,size);
    ctx.beginPath();
    ctx.arc(car.x/worldSize*size,car.y/worldSize*size,8,0,Math.PI*2);
    ctx.fillStyle = "#fa5314";
    ctx.fill();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 3;
    ctx.stroke();
    return;
  }
  const zoom = Math.max(Math.min(w,h)/420, Math.max(w,h)/765);
  const x = clamp(car.x+car.vx*2.7-w/(2*zoom),0,worldSize-w/zoom);
  const y = clamp(car.y+car.vy*2.7-h/(2*zoom),0,worldSize-h/zoom);
  ctx.setTransform(zoom,0,0,zoom,-x*zoom,-y*zoom);
  terrain(x,y,w/zoom,h/zoom);
  ctx.beginPath();
  for (let i = Math.max(1,trail-tracks.length+1); i<trail; i++) {
    const a = tracks[(i-1)%tracks.length], b = tracks[i%tracks.length];
    if (!b.join || b.x<x-12 || b.y<y-12 || b.x>x+w/zoom+12 || b.y>y+h/zoom+12) continue;
    ctx.moveTo(a.x-a.dx,a.y-a.dy);
    ctx.lineTo(b.x-b.dx,b.y-b.dy);
    ctx.moveTo(a.x+a.dx,a.y+a.dy);
    ctx.lineTo(b.x+b.dx,b.y+b.dy);
  }
  ctx.strokeStyle = "#18203370";
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.stroke();

  traffic.draw(ctx,coupe,car);
  ctx.save();
  ctx.translate(car.x,car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = "#1c193d88";
  ctx.beginPath();
  ctx.roundRect(-7,-12,14,28,3);
  ctx.fill();
  ctx.drawImage(coupe,-9,-13.5,18,27);
  ctx.restore();
  ctx.fillStyle = "#fff4ef";
  for (const p of powder) {
    if (p.life <= 0) continue;
    ctx.globalAlpha = p.life*0.68;
    ctx.beginPath();
    ctx.arc(p.x,p.y,p.size*(1.3-p.life*2),0,Math.PI*2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const kmh = String(Math.round(Math.hypot(car.vx,car.vy)*3.6));
  if (speed.textContent !== kmh) speed.textContent = kmh;
}

let last = 0, elapsed = 0;
function frame(now) {
  elapsed += Math.min((now-last)/1000,0.1);
  last = now;
  while (elapsed >= dt) {
    step();
    elapsed -= dt;
  }
  if (dirty) render();
  dirty = false;
  requestAnimationFrame(frame);
}
Promise.all([overview.decode(),coupe.decode()]).then(() => requestAnimationFrame(frame))
  .catch(() => { document.querySelector("small").textContent = "Could not load artwork"; });
