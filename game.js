"use strict";

const network = createRoads(paths,worldWidth,worldHeight);
const traffic = createTraffic(paths);
const sprint = createSprint(paths);
const sound = createDriveAudio(document.querySelector("#sound"));
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d", {alpha:false});
const speed = document.querySelector("#speed");
const map = document.querySelector("#map");
const boundsButton = document.querySelector("#bounds");
const slideLabel = document.querySelector("#slide");
const district = document.querySelector("small");
const overview = new Image(), coupe = new Image();
overview.src = "assets/overview.webp";
coupe.src = "assets/coupe.webp";

const keys = new Set();
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const dt = 1 / 60;
const car = {};
const camera = {};
const previous = {};
let throttle = 0, braking = false;
let dirty = true, exploringMap = false;
let showBounds = false, boundaryPath, boundaryLayer;
const tracks = Array.from({length:900}, () => ({}));
const powder = Array.from({length:100}, () => ({}));
let trail = 0, flake = 0, exhaust = 0;

function reset(x=733*scale, y=620.3*scale, angle=Math.PI/2) {
  keys.clear();
  touchDrive.clear();
  dirty = true;
  Object.assign(car, {x, y, vx:0, vy:0, angle, steer:0, yawRate:0, shoulder:false, snow:0, bank:0});
  Object.assign(previous, {x,y,angle});
  Object.assign(camera, {leadX:0,leadY:0,speed:0});
  throttle = 0;
  braking = false;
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
  touchDrive.clear();
  dirty = true;
}
map.onclick = toggleMap;
boundsButton.onclick = () => {
  showBounds = !showBounds;
  boundsButton.setAttribute("aria-pressed", String(showBounds));
  dirty = true;
};
function restart(racing = sprint.active) {
  if (exploringMap) toggleMap();
  if (racing) {
    sprint.set(true);
    const {x,y,angle} = sprint.start;
    reset(x,y,angle);
  } else reset();
}
document.querySelector("#reset").onclick = () => restart();
document.querySelector("#sprint").onclick = () => {
  if (sprint.active) {
    sprint.set(false);
    if (exploringMap) toggleMap();
  } else {
    restart(true);
  }
};

function mapBounds() {
  // Keep the entire coastline tappable between the map controls.
  const top = document.querySelector("nav").getBoundingClientRect().bottom + 6;
  const bottom = document.querySelector("#sprint").getBoundingClientRect().top;
  const zoom = Math.min(canvas.width/worldWidth, (bottom-top)*canvas.height/canvas.clientHeight/worldHeight);
  const width = worldWidth*zoom, height = worldHeight*zoom;
  return {x:(canvas.width-width)/2, y:((top+bottom)*canvas.height/canvas.clientHeight-height)/2, width, height, zoom};
}

canvas.onclick = e => {
  if (!exploringMap) return;
  const bounds = mapBounds();
  const x = (e.offsetX*canvas.width/canvas.clientWidth-bounds.x)/bounds.zoom;
  const y = (e.offsetY*canvas.height/canvas.clientHeight-bounds.y)/bounds.zoom;
  if (x<0 || x>worldWidth || y<0 || y>worldHeight) return;
  const point = network.nearest(x,y);
  if (point.distance > Math.min(worldWidth,worldHeight)*0.04) return;
  sprint.set(false);
  toggleMap();
  reset(point.x,point.y,point.angle);
};

addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (e.repeat) return;
  if (e.code === "KeyR") document.querySelector("#reset").click();
  if (e.code === "KeyB") boundsButton.click();
  if (e.code === "KeyT") document.querySelector("#sprint").click();
  if (e.code === "KeyM" || (exploringMap && e.code === "Escape")) toggleMap();
  keys.add(e.code);
});
addEventListener("keyup", e => keys.delete(e.code));
addEventListener("blur", () => keys.clear());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    keys.clear();
    sound.update(car,0,true);
  }
  last = performance.now();
});

function step() {
  if (exploringMap) return;
  traffic.step(dt);
  dirty = true;
  const turn = touchDrive.turn || Number(keys.has("ArrowRight") || keys.has("KeyD"))
                                - Number(keys.has("ArrowLeft") || keys.has("KeyA"));
  const pedal = touchDrive.pedal || Number(keys.has("ArrowUp") || keys.has("KeyW"))
                                  - Number(keys.has("ArrowDown") || keys.has("KeyS"));
  previous.x = car.x;
  previous.y = car.y;
  previous.angle = car.angle;
  if (pedal || car.vx || car.vy) {
    drive(car, turn, pedal, touchDrive.slide || keys.has("Space"), dt);
    network.constrain(car, dt);
  } else car.steer = 0;
  sprint.step(car,pedal);
  const s = Math.sin(car.angle), c = Math.cos(car.angle);
  const forward = car.vx*s - car.vy*c;
  braking = pedal*forward < 0;
  throttle = braking ? 0 : Math.abs(pedal);
  camera.leadX += (car.vx*3.4-camera.leadX)*0.09;
  camera.leadY += (car.vy*3.4-camera.leadY)*0.09;
  camera.speed += (Math.hypot(car.vx,car.vy)-camera.speed)*0.04;
  slideLabel.hidden = !car.sliding;

  for (const p of powder) {
    if (p.life > 0) {
      p.life -= dt;
      p.x += p.dx*dt;
      p.y += p.dy*dt;
    }
  }
  if (Math.abs(forward)<8 && ++exhaust%7===0) {
    const puff = powder[flake++ % powder.length];
    Object.assign(puff, {x:car.x-s*12+c*3, y:car.y+c*12+s*3,
      dx:4-s*14+Math.random()*6, dy:c*14-4, life:0.65, size:3+Math.random()*2});
  }
  if (Math.abs(forward) < 1) return;
  const x = car.x-s*8, y = car.y+c*8;
  const prev = tracks[(trail+tracks.length-1)%tracks.length];
  const spray = car.sliding || car.shoulder || braking;
  if (!trail || (x-prev.x)**2 + (y-prev.y)**2 > 4) {
    const mark = tracks[trail++ % tracks.length];
    Object.assign(mark, {x,y,dx:c*4,dy:s*4,join:trail>1 && (x-prev.x)**2+(y-prev.y)**2<64});
  }
  if (spray || (pedal && Math.random()<0.18)) {
    const sign = Math.random()<0.5 ? -1 : 1;
    const p = powder[flake++ % powder.length];
    const spread = sign*(9+Math.random()*18)*(1+car.snow);
    Object.assign(p, {x:x+sign*c*5, y:y+sign*s*5, dx:c*spread-s*forward,
      dy:s*spread+c*forward, life:0.55, size:(spray ? 6 : 2)*Math.random()+1});
  }
}

function resize() {
  dirty = true;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2, 1600/w, 1200/h);
  canvas.width = Math.round(w*ratio);
  canvas.height = Math.round(h*ratio);
}
addEventListener("resize", resize);
new ResizeObserver(resize).observe(canvas);
resize();

// Keep a one-tile prefetch ring and cap the working set at roughly 14.1 MiB of RGBA tiles.
const terrainColumns = 64, terrainRows = 40;
const terrainTiles = new Map();
const unavailableTerrainTiles = new Uint8Array(terrainColumns * terrainRows);

let visibleTiles = [], terrainWindow = -1;

function terrain(x,y,w,h) {
  const tileWidth = worldWidth/terrainColumns, tileHeight = worldHeight/terrainRows;
  const firstCol = Math.max(0, Math.floor(x/tileWidth));
  const lastCol = Math.min(terrainColumns-1, Math.ceil((x+w)/tileWidth)-1);
  const firstRow = Math.max(0, Math.floor(y/tileHeight));
  const lastRow = Math.min(terrainRows-1, Math.ceil((y+h)/tileHeight)-1);
  // Rebuild the queue only on tile crossings or decode completion.
  const windowId = ((firstRow*64+firstCol)*40+lastRow)*64+lastCol;
  if (windowId !== terrainWindow) {
    terrainWindow = windowId;
    visibleTiles = [];
    requestTerrain(firstCol,lastCol,firstRow,lastRow);
  }
  ctx.drawImage(overview,0,0,worldWidth,worldHeight);
  const bleedX = 2*tileWidth/192, bleedY = 2*tileHeight/192;
  for (const {image,row,col} of visibleTiles) {
    ctx.drawImage(image,col*tileWidth-bleedX,row*tileHeight-bleedY,
      tileWidth+2*bleedX,tileHeight+2*bleedY);
  }
}

function requestTerrain(firstCol,lastCol,firstRow,lastRow) {
  const centerCol = (firstCol+lastCol)/2, centerRow = (firstRow+lastRow)/2;
  const nearby = [];
  for (let row = Math.max(0,firstRow-1); row <= Math.min(terrainRows-1,lastRow+1); row++) {
    for (let col = Math.max(0,firstCol-1); col <= Math.min(terrainColumns-1,lastCol+1); col++) {
      const id = row*terrainColumns+col;
      if (unavailableTerrainTiles[id]) continue;
      const visible = row >= firstRow && row <= lastRow && col >= firstCol && col <= lastCol;
      const distance = (row-centerRow)**2 + (col-centerCol)**2;
      nearby.push({id,row,col,visible,distance});
    }
  }
  nearby.sort((a,b) => b.visible-a.visible || a.distance-b.distance);
  if (nearby.length > 96) nearby.length = 96;

  const wanted = new Set(nearby.map(({id}) => id));
  let loading = 0;
  for (const [id,tile] of terrainTiles) {
    if (wanted.has(id)) {
      if (!tile.ready) loading++;
    } else {
      terrainTiles.delete(id);
      if (!tile.ready) tile.image.removeAttribute("src");
    }
  }

  for (const {id,row,col,visible} of nearby) {
    let tile = terrainTiles.get(id);
    if (!tile && loading < 6) {
      const image = new Image();
      tile = {image, ready:false};
      terrainTiles.set(id,tile);
      loading++;
      image.src = `assets/nordvik/${id}.webp`;
      image.decode().then(() => {
        tile.ready = true;
        terrainWindow = -1;
        dirty = true;
      }, () => {
        if (terrainTiles.get(id) !== tile) return;
        unavailableTerrainTiles[id] = 1;
        terrainTiles.delete(id);
        terrainWindow = -1;
        dirty = true;
      });
    }
    if (visible && tile?.ready) visibleTiles.push({image:tile.image,row,col});
  }
}

function locationName(x,y) {
  if (x>1265 && y<375) return "Mountain Pass";
  if (x>1190 && y>440) return "River Valley";
  if (x>900 && y>360) return "Nordvik Harbour";
  if (y>560) return "South Shore";
  if (x<495 && y>380) return "Fjord Bridge";
  return x<305 ? "West Harbour" : "North Shore";
}

function drawBoundaries(zoom, offsetX, offsetY) {
  boundaryPath ??= network.boundaryPath();
  boundaryLayer ??= document.createElement("canvas");
  if (boundaryLayer.width !== canvas.width) boundaryLayer.width = canvas.width;
  if (boundaryLayer.height !== canvas.height) boundaryLayer.height = canvas.height;
  const layer = boundaryLayer.getContext("2d");
  layer.resetTransform();
  layer.clearRect(0,0,canvas.width,canvas.height);
  layer.setTransform(zoom,0,0,zoom,offsetX,offsetY);
  layer.globalCompositeOperation = "source-over";
  layer.strokeStyle = "#ff303e";
  layer.lineJoin = "round";
  layer.lineWidth = 4 / zoom;
  layer.stroke(boundaryPath);
  // Erase the union of the corridors so the outline stays outside junctions.
  layer.globalCompositeOperation = "destination-out";
  layer.fill(boundaryPath);
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(boundaryLayer,0,0);
  ctx.restore();
}

// Draw a route diagram at map scale so even narrow turnoffs are visible on phones.
const mapRoads = new Path2D();
for (const path of paths) {
  mapRoads.moveTo(path[0][0],path[0][1]);
  for (const [x,y] of path) mapRoads.lineTo(x,y);
}

function drawMap(w,h) {
  const {x,y,width,height,zoom} = mapBounds();
  const pixel = w/canvas.clientWidth;
  ctx.resetTransform();
  ctx.fillStyle = "#101d2b";
  ctx.fillRect(0,0,w,h);
  ctx.drawImage(overview,x,y,width,height);
  ctx.save();
  ctx.setTransform(zoom,0,0,zoom,x,y);
  if (showBounds) drawBoundaries(zoom,x,y);
  else {
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0e223caa";
    ctx.lineWidth = 3*pixel/zoom;
    ctx.stroke(mapRoads);
    ctx.strokeStyle = "#ffda98";
    ctx.lineWidth = 1.3*pixel/zoom;
    ctx.stroke(mapRoads);
  }
  ctx.translate(car.x,car.y);
  ctx.rotate(car.angle);
  ctx.scale(pixel/zoom,pixel/zoom);
  ctx.beginPath();
  ctx.moveTo(0,-12);
  ctx.lineTo(8,8);
  ctx.lineTo(0,5);
  ctx.lineTo(-8,8);
  ctx.closePath();
  ctx.fillStyle = "#fa5314";
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function render(blend) {
  const {width:w, height:h} = canvas;
  const place = exploringMap ? "Select a road to travel" : locationName(car.x/scale, car.y/scale);
  if (district.textContent !== place) district.textContent = place;
  if (exploringMap) return drawMap(w,h);
  const cx = previous.x + (car.x-previous.x)*blend;
  const cy = previous.y + (car.y-previous.y)*blend;
  const angle = previous.angle + (car.angle-previous.angle)*blend;
  const zoom = Math.max(Math.min(w,h)/420,Math.max(w,h)/765)/(1+camera.speed*0.004);
  const leadX = clamp(camera.leadX,-0.19*w/zoom,0.19*w/zoom);
  const leadY = clamp(camera.leadY,-0.15*h/zoom,0.15*h/zoom);
  const x = clamp(cx+leadX-w/(2*zoom),0,worldWidth-w/zoom);
  const y = clamp(cy+leadY-h/(2*zoom),0,worldHeight-h/zoom);
  ctx.setTransform(zoom,0,0,zoom,-x*zoom,-y*zoom);
  terrain(x,y,w/zoom,h/zoom);
  if (showBounds) drawBoundaries(zoom,-x*zoom,-y*zoom);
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

  sprint.draw(ctx,car,coupe);
  traffic.draw(ctx,coupe,car);
  ctx.save();
  ctx.translate(cx,cy);
  ctx.rotate(angle);
  const lights = ctx.createLinearGradient(0,-11,0,-52);
  lights.addColorStop(0,"#fff3c551");
  lights.addColorStop(1,"#fff3c500");
  ctx.fillStyle = lights;
  for (const side of [-1,1]) {
    ctx.beginPath();
    ctx.moveTo(side*4-2,-11);
    ctx.lineTo(side*8-14,-52);
    ctx.lineTo(side*8+14,-52);
    ctx.lineTo(side*4+2,-11);
    ctx.fill();
  }
  ctx.fillStyle = "#1c193d88";
  ctx.beginPath();
  ctx.roundRect(-7,-12,14,28,3);
  ctx.fill();
  ctx.drawImage(coupe,-9,-13.5,18,27);
  if (braking) {
    ctx.fillStyle = "#ff391e";
    ctx.shadowColor = "#ff1800";
    ctx.shadowBlur = 5*zoom;
    for (const side of [-1,1]) ctx.fillRect(side*4-1.6,10,3.2,1.6);
  }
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
  if (dirty || (!exploringMap && (car.vx || car.vy))) render(elapsed/dt);
  sound.update(car,throttle,exploringMap || document.hidden);
  dirty = false;
  requestAnimationFrame(frame);
}
Promise.all([overview.decode(),coupe.decode()]).then(() => requestAnimationFrame(frame))
  .catch(() => { document.querySelector("small").textContent = "Could not load artwork"; });
