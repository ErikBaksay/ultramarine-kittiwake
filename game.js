"use strict";

// Keep road and physics coordinates independent of texture resolution.
const worldSize = 1254; // Six world units per metre.
const road = [
  [139,460],[140,410],[150,356],[172,310],[208,268],[250,232],[303,200],
  [360,181],[423,172],[479,175],[531,187],[581,210],[630,244],[681,269],
  [730,284],[777,287],[839,276],[887,271],[932,275],[978,290],[1025,316],
  [1067,353],[1101,400],[1125,452],[1145,515],[1152,576],[1148,640],
  [1135,704],[1113,769],[1087,828],[1057,878],[1021,918],[983,947],
  [938,966],[891,973],[845,968],[801,952],[760,926],[716,895],[673,871],
  [630,859],[595,859],[555,869],[517,886],[470,912],[424,931],[376,940],
  [327,940],[279,931],[234,914],[189,888],[151,856],[119,814],[100,765],
  [94,713],[101,661],[119,594],[133,529]
];
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d", {alpha:false});
const speed = document.querySelector("#speed");
const mode = document.querySelector("#mode");
const lake = new Image(), coupe = new Image();
lake.src = "assets/lake.webp";
coupe.src = "assets/coupe.webp";

const keys = new Set();
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const dt = 1 / 60;
const car = {};
let drift = true, dirty = true;
const tracks = Array.from({length:900}, () => ({}));
const powder = Array.from({length:100}, () => ({}));
let trail = 0, flake = 0;

function reset() {
  dirty = true;
  Object.assign(car, {x:146, y:455, vx:0, vy:0, angle:0, steer:0, shoulder:false});
  document.querySelector("#slide").hidden = true;
  car.sliding = car.assisted = false;
  trail = flake = 0;
  for (const p of powder) p.life = 0;
}
reset();
mode.onclick = () => {
  drift = !drift;
  mode.textContent = drift ? "Drift" : "Grip";
  document.querySelector("#hint").textContent = drift ? "Steer at speed to drift" : "Hold Space + steer to drift";
};
document.querySelector("#reset").onclick = reset;

addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (e.repeat) return;
  if (e.code === "KeyR") reset();
  if (e.code === "KeyM") mode.click();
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

function snowbanks() {
  let best = Infinity, nx, ny;
  for (let i = 0; i < road.length; i++) {
    const [x,y] = road[i], [u,v] = road[(i+1) % road.length];
    const dx = u-x, dy = v-y;
    const t = clamp(((car.x-x)*dx + (car.y-y)*dy)/(dx*dx + dy*dy), 0, 1);
    const a = car.x-x-dx*t, b = car.y-y-dy*t;
    const d = a*a + b*b;
    if (d < best) {
      best = d;
      nx = a;
      ny = b;
    }
  }
  car.shoulder = best > 18*18;
  if (best <= 25*25) return;
  const distance = Math.sqrt(best);
  nx /= distance;
  ny /= distance;
  car.x -= nx*(distance-25);
  car.y -= ny*(distance-25);
  // Keep momentum along the bank and absorb the outward component.
  const impact = Math.max(0, car.vx*nx + car.vy*ny);
  car.vx -= nx*impact;
  car.vy -= ny*impact;
}

function step() {
  const turn = Number(keys.has("ArrowRight") || keys.has("KeyD"))
             - Number(keys.has("ArrowLeft") || keys.has("KeyA"));
  const pedal = Number(keys.has("ArrowUp") || keys.has("KeyW"))
              - Number(keys.has("ArrowDown") || keys.has("KeyS"));
  if (!pedal && !car.vx && !car.vy && !powder.some(p => p.life > 0)) {
    car.steer = 0;
    return;
  }
  dirty = true;
  const slide = keys.has("Space");
  car.steer += (turn-car.steer)*0.22;
  const s = Math.sin(car.angle), c = Math.cos(car.angle);
  let forward = car.vx*s - car.vy*c;
  let side = car.vx*c + car.vy*s;
  const acceleration = forward*pedal < 0 ? 13 : pedal > 0 ? 7 : 4;
  forward += pedal*acceleration*dt;
  const drag = 0.13 + Math.abs(forward)*0.005 + (car.shoulder ? 1.4 : 0);
  forward *= 1-drag*dt;
  if (!pedal) forward -= clamp(forward,-dt,dt);
  forward = Math.max(-7, forward);
  // In a powered slide the tyres guide the travel direction while the
  // chassis turns further into the bend. Ease the slip out on release.
  const assist = (slide || (drift && pedal >= 0)) && forward > 3;
  const slip = Math.atan2(-side, Math.max(forward, 0.1));
  car.assisted = assist || (car.assisted && forward > 1 && Math.abs(slip) > 0.04);
  if (car.assisted) {
    const target = (assist ? car.steer : 0) * (slide ? 0.84 : 0.63) * clamp((forward-3)/4, 0, 1);
    const travel = car.angle - slip + car.steer*dt*clamp(forward/8,0,1)*1.48;
    const magnitude = Math.hypot(forward,side)*(1-dt*(slide ? 0.22 : 0.08));
    car.angle = travel + slip + (target-slip)*dt*6;
    car.vx = Math.sin(travel)*magnitude;
    car.vy = -Math.cos(travel)*magnitude;
  } else {
    side *= Math.exp(-dt*10);
    if (Math.abs(side) < 0.001) side = 0;
    car.vx = s*forward + c*side;
    car.vy = -c*forward + s*side;
    car.angle += dt*car.steer*clamp(forward/9,-1,1)*1.68;
  }
  car.x += car.vx*6*dt;
  car.y += car.vy*6*dt;
  snowbanks();

  for (const p of powder) {
    if (p.life > 0) {
      p.life -= dt;
      p.x += p.dx*dt;
      p.y += p.dy*dt;
    }
  }
  const sliding = forward > 3 && Math.abs(slip) > 0.32;
  if (car.sliding !== sliding) {
    car.sliding = sliding;
    document.querySelector("#slide").hidden = !sliding;
  }
  if (Math.abs(forward) < 1) return;
  const x = car.x-s*8, y = car.y+c*8;
  const prev = tracks[(trail+tracks.length-1)%tracks.length];
  const spray = sliding || car.shoulder || Math.abs(side)>2;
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

function render() {
  const {width:w, height:h} = canvas;
  const zoom = Math.max(Math.min(w,h)/420, Math.max(w,h)/765);
  const x = clamp(car.x+car.vx*2.7-w/(2*zoom),0,worldSize-w/zoom);
  const y = clamp(car.y+car.vy*2.7-h/(2*zoom),0,worldSize-h/zoom);
  ctx.setTransform(zoom,0,0,zoom,-x*zoom,-y*zoom);
  ctx.drawImage(lake,0,0,worldSize,worldSize);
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
Promise.all([lake.decode(),coupe.decode()]).then(() => requestAnimationFrame(frame))
  .catch(() => { document.querySelector("small").textContent = "Could not load artwork"; });
