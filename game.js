"use strict";

const network = createRoads(paths);
const traffic = createTraffic(paths);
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
let dirty = true, exploringMap = false;
let showBounds = false, boundaryPath, boundaryLayer;
const tracks = Array.from({length:900}, () => ({}));
const powder = Array.from({length:100}, () => ({}));
let trail = 0, flake = 0;

function reset(x=733*scale, y=620.3*scale, angle=Math.PI/2) {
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
boundsButton.onclick = () => {
  showBounds = !showBounds;
  boundsButton.setAttribute("aria-pressed", String(showBounds));
  dirty = true;
};
document.querySelector("#reset").onclick = () => {
  if (exploringMap) toggleMap();
  reset();
};

function mapBounds() {
  const zoom = Math.min(canvas.width/worldWidth,canvas.height/worldHeight);
  const width = worldWidth*zoom, height = worldHeight*zoom;
  return {x:(canvas.width-width)/2, y:(canvas.height-height)/2, width, height, zoom};
}

canvas.onclick = e => {
  if (!exploringMap) return;
  const bounds = mapBounds();
  const x = (e.offsetX*canvas.width/canvas.clientWidth-bounds.x)/bounds.zoom;
  const y = (e.offsetY*canvas.height/canvas.clientHeight-bounds.y)/bounds.zoom;
  if (x<0 || x>worldWidth || y<0 || y>worldHeight) return;
  const point = network.nearest(x,y);
  if (point.distance > Math.min(worldWidth,worldHeight)*0.04) return;
  toggleMap();
  reset(point.x,point.y,point.angle);
};

addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (e.repeat) return;
  if (e.code === "KeyR") document.querySelector("#reset").click();
  if (e.code === "KeyB") boundsButton.click();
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

function render() {
  const {width:w, height:h} = canvas;
  const place = exploringMap ? "Select a road to travel" : locationName(car.x/scale, car.y/scale);
  if (district.textContent !== place) district.textContent = place;
  if (exploringMap) {
    const bounds = mapBounds();
    ctx.resetTransform();
    ctx.fillStyle = "#162032";
    ctx.fillRect(0,0,w,h);
    ctx.drawImage(overview,bounds.x,bounds.y,bounds.width,bounds.height);
    if (showBounds) drawBoundaries(bounds.zoom,bounds.x,bounds.y);
    ctx.beginPath();
    ctx.arc(bounds.x+car.x*bounds.zoom,bounds.y+car.y*bounds.zoom,8,0,Math.PI*2);
    ctx.fillStyle = "#fa5314";
    ctx.fill();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 3;
    ctx.stroke();
    return;
  }
  const zoom = Math.max(Math.min(w,h)/420, Math.max(w,h)/765);
  const x = clamp(car.x+car.vx*2.7-w/(2*zoom),0,worldWidth-w/zoom);
  const y = clamp(car.y+car.vy*2.7-h/(2*zoom),0,worldHeight-h/zoom);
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
