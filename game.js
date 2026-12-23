"use strict";

const network = createRoads(paths,corridors,worldWidth,worldHeight);
const roadmap = createNavigator(paths);
const addressBook = createAddresses(roadmap);
const traffic = createTraffic(roadmap,addressBook);
const trials = createTrials(paths);
const post = createPost(roadmap,addressBook);
const style = createStyle();
const lanterns = createLanterns(paths,network);
const atmosphere = createAtmosphere(paths,worldWidth,worldHeight);
const helper = createHelper(paths,roadmap);
const sound = createDriveAudio();
const canvas = document.querySelector("#view");
const ctx = canvas.getContext("2d", {alpha:false});
const minimap = document.querySelector("#minimap");
const mini = minimap.getContext("2d");
const overview = new Image();
const picture = src => Object.assign(new Image(),{src});
const art = Object.fromEntries(cars.map(({id}) => [id,{car:picture(`assets/${id}.webp`),body:picture(`assets/${id}-body.webp`)}]));
overview.src = "assets/overview.webp";

const keys = new Set();
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const dt = 1 / 60;
const car = {}, camera = {}, previous = {};
const view = {x:0, y:0, w:1, h:1, zoom:1};
let mode = "title", exploringMap = false, dirty = true;
let throttle = 0, braking = false, showBounds = false, boundaryPath, boundaryLayer;
let tryout = null;  // The look on a test drive, the seconds left and where to return.
let painter, sprite, exhibit, exhibitLength = 27, streak = 0, trialAlong = 0, knock = 0, driven = 0, region = "";
let detail = 1, pixelCap = 1600, ticks = 0, steered = -9;
const handheld = matchMedia("(pointer:coarse)");

// Tyre marks are short world-space segments. Powder is a pool of soft sprites.
const marks = Array.from({length:3000}, () => ({}));
const powder = Array.from({length:360}, () => ({life:0}));
const wheels = [[-6,9],[6,9],[-6,-8.5],[6,-8.5]].map(([x,y]) => ({x:x*carSize,y:y*carSize}));
let mark = 0, flake = 0, exhaust = 0;

let photo = null;  // A free camera position while taking a picture.
const paused = () => photo || exploringMap || ui.paneled || ui.resulting || mode==="title";

function reset(x=733*scale, y=620.3*scale, angle=Math.PI/2) {
  keys.clear();
  touchDrive.clear();
  helper.clear();
  steered = -9;
  dirty = true;
  Object.assign(car, {x, y, vx:0, vy:0, angle, steer:0, yawRate:0, shoulder:false, snow:0, bank:0});
  Object.assign(previous, {x,y,angle,leadX:0,leadY:0});
  Object.assign(camera, {leadX:0,leadY:0,speed:0,shake:0});
  throttle = trialAlong = 0;
  braking = false;
  car.sliding = car.assisted = false;
  style.clear();
  for (const wheel of wheels) wheel.last = null;
  for (const p of powder) p.life = 0;
}

const ui = createInterface({
  trials, lanternTotal:lanterns.items.length,
  lanterns:() => lanterns.count,
  status:() => ({mode, job:post.job}),
  bounds:() => showBounds,
  setBounds(value) { showBounds = value; dirty = true; },
  tap:() => sound.play("tap"),
  sound:name => sound.play(name),
  wake:() => sound.start(),
  changed() { if (ui.tab==="garage") learn("garage"); keys.clear(); touchDrive.clear(); dirty = true; },
  repaint, preferences, start, dropPost, tryCar, endTry,
  trying:() => tryout?.look,
  portrait(model,paintId) {
    const paint = paints.find(item => item.id===paintId) ?? paints[0];
    return painter?.paint(model,paint.color,"none",2) ?? "";
  },
  photo() {
    if (exploringMap) toggleMap();
    setPhoto(true);
  },
  quit() {
    ui.fade(() => {
      ui.close();
      trials.end();
      post.cancel();
      mode = "title";
      ui.flag("titled",true);
      document.querySelector("#choices button").focus({preventScroll:true});
    });
  }
});
reset();

const worn = () => tryout?.look ?? profile.state;
function repaint() {
  if (!painter) return;  // The artwork is still loading.
  const model = look => cars.find(item => item.id===look.car) ?? cars[0];
  const dress = (look,size) => painter.paint(model(look),(paints.find(item => item.id===look.paint) ?? paints[0]).color,look.extra,size);
  const shown = ui.look ?? worn();
  car.model = model(worn());
  sprite = dress(worn(),1);
  exhibit = dress(shown,2);
  exhibitLength = model(shown).length;
  dirty = true;
}
function preferences(field) {
  if (field === "time") learn("light");
  if (field === "help") learn("help");
  if (!field || field === "picture") setPicture(profile.state.picture);
  sound.setSound(profile.state.sound);
  sound.setMusic(profile.state.music);
  atmosphere.set(profile.state.time);
}

// Small suggestions while driving, each shown once and skipped if the player already found the feature.
const tips = [
  {id:"light", title:"Pick your light", text:"Golden hour, dusk, night, or let the day pass.", label:"Change light", key:"N", action:() => nextTime()},
  {id:"help", title:"The car helps you steer", text:"It follows the road until you turn. Prefer full control?", label:"Settings", action:() => ui.open("settings"),
    ready:() => !handheld.matches && profile.state.help},
  {id:"parcel", title:"Want somewhere to go?", text:"Deliver a parcel and earn kroner.", label:"Take a parcel", key:"P", action:() => { if (!post.job) takeParcel(); },
    ready:() => !post.job},
  {id:"garage", title:"Make the car yours", text:"New cars, paint and roof extras are in the garage.", label:"Garage", key:"G", action:() => ui.open("garage"),
    ready:() => profile.state.kroner>=100},
  {id:"map", title:"See the whole coast", text:"Pick any road on the map to go there.", label:"Map", key:"M", action:() => toggleMap(), ready:() => !post.job},
  {id:"photo", title:"Nice view?", text:"Photo mode stops time and frees the camera.", label:"Photo mode", key:"C", action:() => setPhoto(true)},
  {id:"picture", title:"Sharper or smoother", text:"Graphics quality is under Settings.", label:"Settings", action:() => ui.open("settings")}
];
let tipWait = 14, tipLeft = 0;
function learn(id) {
  const {tips:known} = profile.state;
  if (!known.includes(id)) { known.push(id); profile.save(); }
}
function suggest() {
  if (tipLeft>0) {
    tipLeft -= dt;
    if (tipLeft<=0 || mode==="trial") { tipLeft = 0; ui.tip(null); }
    return;
  }
  if (mode==="trial" || tryout || Math.hypot(car.vx,car.vy)<3) return;
  tipWait -= dt;
  if (tipWait>0) return;
  tipWait = 28;
  const item = tips.find(({id,ready}) => !profile.state.tips.includes(id) && (!ready || ready()));
  if (!item) return;
  learn(item.id);
  tipLeft = 11;
  ui.tip(item);
}

function start(next,id) {
  sound.start();
  if (mode==="title" && !profile.state.ready) return ui.setup(() => start(next,id));
  const from = tryout?.back.mode ?? mode;
  const work = () => {
    leaveTry();
    ui.close();
    ui.hideResult();
    if (exploringMap) toggleMap();
    ui.flag("titled",false);
    document.activeElement?.blur?.();
    mode = next;
    if (next === "trial") {
      post.cancel();
      const {x,y,angle} = trials.begin(id);
      reset(x,y,angle);
      ui.welcome(trials.event.name);
      return;
    }
    trials.end();
    if (from === "title") {
      reset();
      region = "";
    }
    if (from === "trial") mode = next = next==="post" ? "post" : "free";
    if (next === "post") takeParcel();
  };
  if (from==="title" || next==="trial" || from==="trial") ui.fade(work);
  else work();
}

// Half a minute with any car, paint and load, bought or not. Nothing is earned, saved or lost.
function tryCar(look) {
  sound.start();
  if (mode==="title" && !profile.state.ready) return ui.setup(() => tryCar(look));
  ui.fade(() => {
    leaveTry();
    ui.close();
    ui.hideResult();
    if (exploringMap) toggleMap();
    if (mode === "trial") { trials.end(); mode = "free"; }
    tryout = {look, left:30, moving:false, back:{mode,x:car.x,y:car.y,angle:car.angle}};
    mode = "test";
    post.hold(true);
    tipLeft = 0;
    ui.tip(null);
    ui.flag("titled",false);
    ui.flag("testing",true);
    document.activeElement?.blur?.();
    repaint();
    reset();
    ui.welcome(car.model.name);
  });
}
function leaveTry() {
  if (!tryout) return;
  const {back} = tryout;
  if (photo) setPhoto(false);
  tryout = null;
  mode = back.mode;
  post.hold(false);
  ui.flag("testing",false);
  ui.flag("titled",mode==="title");
  repaint();
  reset(back.x,back.y,back.angle);
}
// Back to the garage with the same look on the stand, ready to buy.
function endTry() {
  ui.fade(() => {
    if (!tryout) return;
    const {look} = tryout;
    leaveTry();
    ui.open("garage",look);
  });
}

function takeParcel() {
  mode = "post";
  learn("parcel");
  const job = post.next(car,streak);
  if (job) ui.toast(`Parcel for *${job.stop.name}*`);
}
function dropPost() {
  if (!post.job) return;
  post.cancel();
  streak = 0;
  mode = "free";
  ui.toast("Parcel handed back");
}

const mapButton = document.querySelector("#map");
function toggleMap() {
  if (mode === "title" || tryout || photo || ui.resulting) return;
  ui.close();
  exploringMap = !exploringMap;
  learn("map");
  ui.flag("mapping",exploringMap);
  ui.node("map-note").hidden = !exploringMap;
  ui.text("map-note",post.job ? "Pick a road to travel there and hand back the parcel" :
    mode==="trial" ? "Pick a road to travel there and end the run" : "Pick a road to travel there");
  mapButton.textContent = exploringMap ? "Back" : "Map";
  keys.clear();
  touchDrive.clear();
  dirty = true;
}
// Let go of the button, so a later Space or Enter belongs to the car.
mapButton.onclick = () => { mapButton.blur(); sound.play("tap"); toggleMap(); };

function setPhoto(on) {
  if (on && (mode==="title" || exploringMap || ui.resulting)) return;
  ui.close();
  if (on) learn("photo");
  photo = on ? {x:view.x+view.w/2, y:view.y+view.h/2, zoom:1} : null;
  ui.flag("photo",on);
  ui.node("photo-bar").hidden = !on;
  keys.clear();
  touchDrive.clear();
  dirty = true;
}
function movePhoto() {
  const held = (...codes) => Number(codes.some(code => keys.has(code)));
  const pace = 5.2/photo.zoom;
  photo.x += pace*(held("ArrowRight","KeyD")-held("ArrowLeft","KeyA")+pad.turn);
  photo.y += pace*(held("ArrowDown","KeyS")-held("ArrowUp","KeyW")+pad.lift);
  photo.zoom = clamp(photo.zoom*(1+0.018*(held("Equal","NumpadAdd","KeyE")-held("Minus","NumpadSubtract","KeyQ")+pad.pedal)),0.55,2.6);
  photo.x = clamp(photo.x,view.w/2,worldWidth-view.w/2);
  photo.y = clamp(photo.y,view.h/2,worldHeight-view.h/2);
}
function savePhoto() {
  render(1);
  try {
    canvas.toBlob(blob => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `nordvik-${atmosphere.clock.replace(":","")}.jpg`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href),4000);
      sound.play("chime");
    },"image/jpeg",0.94);
  } catch {
    // Browsers refuse to export artwork that was opened straight from disk.
    ui.node("photo-save").textContent = "Needs the web version";
  }
}
function nextTime() {
  profile.state.time = times[(times.indexOf(profile.state.time)+1)%times.length];
  profile.save();
  preferences("time");
  ui.refresh();
  ui.toast({auto:"The day passes again",golden:"Golden hour",dusk:"Dusk",night:"Night"}[profile.state.time]);
}
ui.node("light").onclick = e => { e.currentTarget.blur(); nextTime(); };
ui.node("photo-save").onclick = savePhoto;
ui.node("photo-time").onclick = nextTime;
ui.node("photo-in").onclick = () => { photo.zoom = clamp(photo.zoom*1.25,0.55,2.6); };
ui.node("photo-out").onclick = () => { photo.zoom = clamp(photo.zoom/1.25,0.55,2.6); };
ui.node("photo-done").onclick = () => setPhoto(false);
// Drag with one finger or the mouse, pinch with two fingers.
const grips = new Map();
canvas.addEventListener("pointerdown", e => {
  if (!photo) return;
  canvas.setPointerCapture(e.pointerId);
  grips.set(e.pointerId,{x:e.clientX,y:e.clientY});
});
canvas.addEventListener("pointermove", e => {
  const grip = grips.get(e.pointerId);
  if (!photo || !grip) return;
  const spread = () => { const [a,b] = [...grips.values()]; return Math.hypot(a.x-b.x,a.y-b.y); };
  const unit = canvas.width/canvas.clientWidth/view.zoom/grips.size, before = grips.size===2 ? spread() : 0;
  photo.x -= (e.clientX-grip.x)*unit;
  photo.y -= (e.clientY-grip.y)*unit;
  Object.assign(grip,{x:e.clientX,y:e.clientY});
  if (before) photo.zoom = clamp(photo.zoom*spread()/before,0.55,2.6);
});
for (const name of ["pointerup","pointercancel","lostpointercapture"]) canvas.addEventListener(name, e => grips.delete(e.pointerId));
canvas.addEventListener("wheel", e => {
  if (photo) photo.zoom = clamp(photo.zoom*Math.exp(-e.deltaY*0.0012),0.55,2.6);
},{passive:true});

// Put the car back on the closest road, still facing the way it was going.
function recover() {
  if (mode === "title" || photo) return;
  if (mode === "trial") return start("trial",trials.event.id);
  if (exploringMap) toggleMap();
  const point = network.nearest(car.x,car.y);
  const flip = Math.cos(point.angle-car.angle)<0 ? Math.PI : 0;
  reset(point.x,point.y,point.angle+flip);
}
document.querySelector("#reset").onclick = e => { e.currentTarget.blur(); recover(); };

function mapBounds() {
  // Keep the entire coastline tappable between the map controls.
  const top = document.querySelector("nav").getBoundingClientRect().bottom + 8;
  const bottom = ui.node("map-note").getBoundingClientRect().top - 8;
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
  trials.end();
  dropPost();
  mode = "free";
  toggleMap();
  reset(point.x,point.y,point.angle);
};

const times = ["auto","golden","dusk","night"];
addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const menus = paused();
  if (!menus && (e.code === "Space" || e.code.startsWith("Arrow"))) e.preventDefault();
  if (e.repeat) return;
  sound.start();
  if (photo) {
    if (e.code === "Escape" || e.code === "KeyC") setPhoto(false);
    else if (e.code === "Enter" && document.activeElement.tagName !== "BUTTON") savePhoto();
    else if (e.code === "KeyN") nextTime();
    else keys.add(e.code);
    return;
  }
  if (e.code === "KeyC" && !menus) return setPhoto(true);
  if (ui.settingUp && e.code !== "Escape" && !e.code.startsWith("Arrow")) return;
  if (e.code === "Escape") {
    if (ui.settingUp) { ui.closeSetup(); ui.node("choices").querySelector("button").focus({preventScroll:true}); }
    else if (exploringMap) toggleMap();
    else if (ui.resulting) start("free");
    else if (ui.paneled) ui.close();
    else if (mode !== "title") ui.open("drive");
    return;
  }
  if (menus && (e.code === "ArrowDown" || e.code === "ArrowUp" || e.code === "ArrowLeft" || e.code === "ArrowRight")) {
    const scope = ui.settingUp ? ui.node("setup") : ui.resulting ? ui.node("result") : ui.paneled ? ui.node("panel") : exploringMap ? null : ui.node("choices");
    if (!scope) return;
    e.preventDefault();
    const list = [...scope.querySelectorAll("button:not(:disabled)")];
    const step = e.code === "ArrowDown" || e.code === "ArrowRight" ? 1 : -1;
    const at = list.indexOf(document.activeElement);
    list.at(at<0 ? Math.min(step,0) : (at+step)%list.length)?.focus();
    return;
  }
  if (e.code === "KeyG" && tryout) return endTry();
  if (e.code === "KeyG") ui.tab === "garage" ? ui.close() : exploringMap || ui.resulting || ui.open("garage");
  if (e.code === "KeyT") ui.tab === "runs" ? ui.close() : exploringMap || ui.resulting || ui.open("runs");
  if (e.code === "KeyM" && !ui.paneled && !ui.resulting) toggleMap();
  if (e.code === "KeyR" && !ui.paneled) recover();
  if (e.code === "KeyB") { showBounds = !showBounds; dirty = true; ui.refresh(); }
  if (e.code === "KeyN") nextTime();
  if (menus) return;
  if (e.code === "KeyP" && mode !== "trial" && !tryout) post.job ? dropPost() : takeParcel();
  if (e.code === "KeyH") sound.play("horn");
  keys.add(e.code);
});
addEventListener("keyup", e => keys.delete(e.code));
addEventListener("pointerdown", () => sound.start());
addEventListener("blur", () => keys.clear());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) keys.clear();
  last = performance.now();
});

const pad = {turn:0, lift:0, pedal:0, slide:false, held:new Set()};
function readGamepad() {
  const source = [...(window.navigator.getGamepads?.() ?? [])].find(item => item?.connected && item.mapping==="standard");
  Object.assign(pad,{turn:0,lift:0,pedal:0,slide:false});
  if (!source) return;
  const push = value => Math.sign(value)*Math.max(0,(Math.abs(value)-0.12)/0.88);
  pad.lift = push(source.axes[1]);
  pad.turn = push(source.axes[0])+Number(source.buttons[15].pressed)-Number(source.buttons[14].pressed);
  pad.pedal = source.buttons[7].value-source.buttons[6].value;
  if (Math.abs(pad.pedal)<0.04) pad.pedal = 0;
  pad.slide = source.buttons[0].pressed || source.buttons[5].pressed;
  for (const [index,action] of [[9,() => photo ? setPhoto(false) : ui.node("menu").click()],
    [1,() => (photo || exploringMap || ui.paneled || ui.resulting || ui.settingUp) && dispatchEvent(new KeyboardEvent("keydown",{code:"Escape"}))],
    [8,toggleMap],[3,recover],[2,() => mode!=="trial" && !tryout && !paused() && (post.job ? dropPost() : takeParcel())]]) {
    const down = source.buttons[index].pressed;
    if (down && !pad.held.has(index)) action();
    down ? pad.held.add(index) : pad.held.delete(index);
  }
  // Menus use normal focus. The direction pad stands in for the arrow keys.
  for (const [index,code] of [[12,"ArrowUp"],[13,"ArrowDown"],[14,"ArrowLeft"],[15,"ArrowRight"]]) {
    const down = source.buttons[index].pressed;
    if (down && !pad.held.has(index) && paused() && !photo) dispatchEvent(new KeyboardEvent("keydown",{code}));
    down ? pad.held.add(index) : pad.held.delete(index);
  }
  if (paused() && source.buttons[0].pressed && !pad.held.has(0)) document.activeElement?.click?.();
  source.buttons[0].pressed ? pad.held.add(0) : pad.held.delete(0);
}

function puff(x,y,dx,dy,life,size,grow=9) {
  Object.assign(powder[flake++%powder.length],{x,y,dx,dy,life,full:life,size,grow});
}

// Blend the driving help with what the player asks for. By touch it does everything but choose the way.
function assist(turn,pedal,slide) {
  const speed = Math.hypot(car.vx,car.vy), forward = car.vx*Math.sin(car.angle)-car.vy*Math.cos(car.angle);
  if (turn || pedal || slide) touchDrive.used = false;
  const touch = touchDrive.held || touchDrive.used;
  if (!touch && !profile.state.help || pedal<0) {
    helper.clear();
    return {turn,pedal,slide};
  }
  if (turn) steered = driven;
  const going = touchDrive.held || pedal>0;
  const run = mode==="trial" && !trials.finished, {job} = post;
  const recent = !touch && driven-steered<45;
  const help = helper.step(car,dt,{
    wish:touch ? touchDrive.wish : recent ? car.angle : null,
    fresh:touch ? touchDrive.fresh : recent,
    back:touch && touchDrive.back(car.angle),
    manual:!going || Boolean(turn),
    route:run ? trials.event.line : job?.route ?? null,
    progress:run ? trialAlong : job?.along ?? 0, stop:!run,
    cap:touch && !run ? car.model.cruise : Infinity, pace:run ? 2.7 : touch ? 1.7 : 2.3,
    others:run ? [] : traffic.active, flair:touch
  });
  if (help.spin) {
    car.angle += help.spin;
    if (ticks%2===0) puff(car.x-Math.sin(car.angle)*5,car.y+Math.cos(car.angle)*5,(Math.random()-0.5)*32,(Math.random()-0.5)*32,0.7,2);
  }
  if (touch && !going) {
    // Letting go rolls to a gentle stop along the road.
    if (speed<0.8) car.vx = car.vy = 0;
    return {turn:help.turn, pedal:speed<0.8 ? 0 : -0.4*Math.sign(forward), slide:false};
  }
  if (touch) return help;
  return {
    turn:turn || (speed>1.5 || going ? help.turn : 0), slide,
    pedal:pedal ? turn ? speed>help.limit+2 ? 0 : pedal : Math.min(pedal,help.pedal) : 0
  };
}

function step() {
  if (exploringMap) return;
  ticks++;
  atmosphere.step(dt);
  dirty = true;
  if (photo) movePhoto();
  if (photo || ui.paneled || mode === "title") return;
  const driving = !ui.resulting;
  const events = traffic.step(dt,car,mode!=="trial");
  let turn = driving ? clamp(pad.turn || Number(keys.has("ArrowRight") || keys.has("KeyD"))
                                - Number(keys.has("ArrowLeft") || keys.has("KeyA")),-1,1) : 0;
  let pedal = driving ? pad.pedal || Number(keys.has("ArrowUp") || keys.has("KeyW"))
                                  - Number(keys.has("ArrowDown") || keys.has("KeyS")) : -Number(car.vx*Math.sin(car.angle)-car.vy*Math.cos(car.angle)>0.5);
  let slide = pad.slide || keys.has("Space");
  if (driving) ({turn,pedal,slide} = assist(turn,pedal,slide));
  previous.x = car.x;
  previous.y = car.y;
  previous.angle = car.angle;
  previous.leadX = camera.leadX;
  previous.leadY = camera.leadY;
  let bump = events.hit;
  if (pedal || car.vx || car.vy) {
    drive(car, turn, pedal, slide, dt);
    const {vx,vy} = car;
    network.constrain(car, dt);
    bump = Math.max(bump,Math.hypot(vx-car.vx,vy-car.vy)-1.5);
  } else car.steer = 0;
  const s = Math.sin(car.angle), c = Math.cos(car.angle);
  const forward = car.vx*s - car.vy*c, pace = Math.hypot(car.vx,car.vy);
  braking = pedal*forward < 0;
  throttle = braking ? 0 : Math.abs(pedal);
  camera.leadX += (car.vx*3.4-camera.leadX)*0.09;
  camera.leadY += (car.vy*3.4-camera.leadY)*0.09;
  camera.speed += (pace-camera.speed)*0.04;
  camera.shake *= 0.88;

  knock -= dt;
  if (bump>2.6 && knock<=0) {
    knock = 0.45;
    camera.shake = Math.min(7,bump*0.7);
    sound.play("hit",bump);
    for (let i=0; i<26; i++) puff(car.x+(Math.random()-0.5)*12,car.y+(Math.random()-0.5)*12,(Math.random()-0.5)*80,(Math.random()-0.5)*80,0.5+Math.random()*0.5,1.4+Math.random()*2.6);
    if (post.job) post.damage(bump*2.2*car.model.care);
    const lost = bump>4.5 ? style.lose() : 0;
    if (lost>300) { ui.toast("Chain lost",true); sound.play("lose"); }
  }
  if (events.horn) sound.play("horn");
  if (events.near) {
    style.near();
    ui.toast("Close pass");
    sound.play("near");
  }
  const banked = style.step(car,dt);
  if (banked) bankChain(banked);

  if (mode === "trial") stepTrial(pedal);
  else if (tryout) {
    tryout.moving ||= pace>0.5;
    if (tryout.moving) tryout.left -= dt;
    if (tryout.left<=0) endTry();
  } else {
    stepPost();
    const found = lanterns.step(car,dt);
    if (found) {
      const all = lanterns.count===lanterns.items.length;
      profile.earn(all ? 500 : 40);
      sound.play("chime");
      ui.toast(all ? "Every lantern is lit. *Aurora paint* is yours" : `Lantern lit *+40 kr*`);
      if (all && !profile.state.paints.includes("aurora")) profile.state.paints.push("aurora");
      for (let i=0; i<20; i++) puff(found.x,found.y,(Math.random()-0.5)*80,(Math.random()-0.5)*80,0.8,2);
    }
    const place = locationName(car.x/scale,car.y/scale);
    if (place!==region && pace>2) {
      if (region || driven>30) ui.welcome(place);
      region = place;
    }
  }
  driven += pace*dt;
  suggest();
  if (ticks%900===0 && Math.random()<0.6 && car.x/scale<1000) sound.play("gull");
  leaveTraces(s,c,forward,pace,pedal);
}

function bankChain(points) {
  if (points<200) return;
  if (tryout) { ui.toast(`Chain *${points.toLocaleString("en")}*`); return sound.play("bank"); }
  post.style(points);
  const kroner = mode==="trial" ? 0 : profile.earn(Math.min(150,points/90));
  const best = points>profile.state.bestDrift;
  if (best) { profile.state.bestDrift = points; profile.save(); }
  ui.toast(`${best && points>1500 ? "Best chain yet" : points>8000 ? "Superb chain" : points>2500 ? "Lovely chain" : "Chain"} *${points.toLocaleString("en")}*${kroner ? ` +${kroner} kr` : ""}`);
  sound.play("bank");
}

function stepPost() {
  const outcome = post.step(car,dt);
  if (!outcome) return;
  streak = outcome.onTime && outcome.condition>40 ? streak+1 : 0;
  const bonus = 1+Math.min(streak-1,5)*0.1*Number(streak>1);
  const paid = profile.earn(outcome.reward*bonus);
  profile.state.deliveries++;
  profile.state.streak = Math.max(profile.state.streak,streak);
  sound.play("parcel");
  ui.toast(`${outcome.stop.name}: ${outcome.onTime ? "on time" : "a little late"} *+${paid} kr*`);
  if (streak>1) ui.toast(`${streak} in a row`);
  takeParcel();
}

function stepTrial(pedal) {
  const event = trials.event, outcome = trials.step(car,pedal);
  const on = event.line.project(car.x,car.y);
  // A closed loop shares its start and finish, so ignore sudden jumps in progress.
  if (Math.abs(on.distance-trialAlong)<200) trialAlong = on.distance;
  if (outcome?.type === "gate") {
    sound.play("gate");
    if (outcome.delta !== null) ui.toast(`${outcome.delta>0 ? "+" : "\u2212"}${Math.abs(outcome.delta).toFixed(2)}`,outcome.delta>0);
  }
  if (outcome?.type !== "finish") return;
  sound.play("finish");
  const places = ["bronze","silver","gold"], held = places.indexOf(profile.state.medals[event.id]);
  const won = places.indexOf(outcome.medal);
  outcome.prize = 0;
  for (let i=held+1; i<=won; i++) outcome.prize += [60,120,200][i];
  if (won>held) profile.state.medals[event.id] = outcome.medal;
  if (outcome.prize) profile.earn(outcome.prize);
  touchDrive.clear();
  keys.clear();
  setTimeout(() => {
    if (mode!=="trial" || !trials.finished) return;
    if (exploringMap) toggleMap();
    if (photo) setPhoto(false);
    ui.close();
    ui.result(event,outcome);
  },700);
}

function leaveTraces(s,c,forward,pace,pedal) {
  for (const p of powder) {
    if (p.life<=0) continue;
    p.life -= dt;
    p.x += p.dx*dt;
    p.y += p.dy*dt;
    p.dx *= 0.965;
    p.dy *= 0.965;
    p.size += p.grow*dt;
  }
  if (!car.model.electric && Math.abs(forward)<8 && ++exhaust%7===0) {
    puff(car.x-s*7.5+c*1.7,car.y+c*7.5+s*1.7,3-s*9+Math.random()*4,c*9-3,0.8,1.2,5);
  }
  wheels.forEach((wheel,i) => {
    const x = car.x+c*wheel.x-s*wheel.y, y = car.y+s*wheel.x+c*wheel.y;
    const last = wheel.last;
    // Front tyres follow the rear pair unless the car is sideways.
    const wanted = pace>0.6 && (i<2 || car.sliding);
    if (!wanted) { wheel.last = null; return; }
    if (last) {
      const gap = Math.hypot(x-last.x,y-last.y);
      if (gap<2.8) return;
      if (gap<40) Object.assign(marks[mark++%marks.length],{ax:last.x,ay:last.y,bx:x,by:y,heavy:car.sliding || (braking && pace>5),snow:car.snow>0.35});
    }
    wheel.last = {x,y};
  });
  if (pace<2) return;
  const wash = (car.sliding ? 2.2 : 0)+(braking && pace>6 ? 0.8 : 0)+car.snow*pace*0.09+(pedal ? pace*0.012 : 0);
  let amount = wash*detail;
  while (amount>Math.random()) {
    amount--;
    const wheel = wheels[Math.random()<0.5 ? 0 : 1], out = Math.sign(wheel.x);
    const throwOut = (car.sliding ? 12 : 7)+Math.random()*18;
    puff(car.x+c*wheel.x-s*wheel.y,car.y+s*wheel.x+c*wheel.y,
      car.vx*(1.2+Math.random()*1.4)+c*out*throwOut*(1+car.snow),car.vy*(1.2+Math.random()*1.4)+s*out*throwOut*(1+car.snow),
      0.4+Math.random()*0.6,0.9+Math.random()*1.5+car.snow*0.8,5.5+car.snow*4);
  }
}

function resize() {
  dirty = true;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2, pixelCap/Math.max(w,h), pixelCap*0.75/Math.min(w,h));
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
  if (y>655 && x>870) return "Elve Valley";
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
  ctx.fillStyle = "#0b1626";
  ctx.fillRect(0,0,w,h);
  ctx.drawImage(overview,x,y,width,height);
  ctx.save();
  ctx.setTransform(zoom,0,0,zoom,x,y);
  const unit = pixel/zoom;
  if (showBounds) drawBoundaries(zoom,x,y);
  else {
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0e223cb0";
    ctx.lineWidth = 3.6*unit;
    ctx.stroke(mapRoads);
    ctx.strokeStyle = "#fff0d2";
    ctx.lineWidth = 1.5*unit;
    ctx.stroke(mapRoads);
  }
  if (post.job) strokeRoute(ctx,post.job.route,"#ffb84d",3.4*unit);
  for (const {x,y,lit} of lanterns.items) {
    ctx.beginPath();
    ctx.arc(x,y,4.2*unit,0,7);
    ctx.fillStyle = lit ? "#ffc873" : "#13233a";
    ctx.fill();
    ctx.strokeStyle = lit ? "#7a4a10" : "#ffc873";
    ctx.lineWidth = 1.5*unit;
    ctx.stroke();
  }
  if (post.job) {
    const {stop} = post.job;
    ctx.font = `700 ${14*unit}px "Inter Display",Inter,system-ui,sans-serif`;
    ctx.textAlign = stop.x>worldWidth*0.8 ? "right" : stop.x<worldWidth*0.15 ? "left" : "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4*unit;
    ctx.strokeStyle = "#0b1626";
    ctx.strokeText(stop.name,stop.x,stop.y-14*unit);
    ctx.fillStyle = "#fff";
    ctx.fillText(stop.name,stop.x,stop.y-14*unit);
    ctx.beginPath(); ctx.arc(stop.x,stop.y,7*unit,0,7);
    ctx.fillStyle = "#ff6a2b"; ctx.fill();
    ctx.lineWidth = 2*unit; ctx.strokeStyle = "#fff"; ctx.stroke();
  }
  drawArrow(ctx,car.x,car.y,car.angle,unit);
  ctx.restore();
}

function strokeRoute(c,route,color,width) {
  c.beginPath();
  route.points.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
  c.lineJoin = c.lineCap = "round";
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function drawArrow(c,x,y,angle,unit) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.scale(unit,unit);
  c.beginPath();
  c.moveTo(0,-12);
  c.lineTo(8,8);
  c.lineTo(0,4);
  c.lineTo(-8,8);
  c.closePath();
  c.fillStyle = "#ff5a18";
  c.fill();
  c.strokeStyle = "#fff";
  c.lineWidth = 2.2;
  c.stroke();
  c.restore();
}

function drawMinimap() {
  const size = 300, zoom = 0.155;
  mini.save();
  mini.fillStyle = "#0b1626";
  mini.fillRect(0,0,size,size);
  mini.translate(size/2,size/2);
  mini.scale(zoom,zoom);
  mini.translate(-car.x,-car.y);
  const reach = size/zoom/2+20;
  // Copy only the visible part of the overview.
  const sx = clamp((car.x-reach)/scale,0,1585), sy = clamp((car.y-reach)/scale,0,991);
  const sw = clamp((car.x+reach)/scale,sx+1,1586)-sx, sh = clamp((car.y+reach)/scale,sy+1,992)-sy;
  mini.globalAlpha = 0.62;
  mini.drawImage(overview,sx,sy,sw,sh,sx*scale,sy*scale,sw*scale,sh*scale);
  mini.globalAlpha = 1;
  mini.strokeStyle = "#f3f7ffd8";
  mini.lineJoin = "round";
  mini.lineWidth = 22;
  mini.stroke(mapRoads);
  if (post.job) strokeRoute(mini,post.job.route,"#ffb84d",34);
  if (mode==="trial") strokeRoute(mini,trials.event.line,"#5ff0d8",34);
  for (const {x,y,lit} of lanterns.items) {
    if (Math.abs(x-car.x)>reach || Math.abs(y-car.y)>reach) continue;
    mini.beginPath();
    mini.arc(x,y,38,0,7);
    mini.fillStyle = lit ? "#ffc873" : "#13233a";
    mini.fill();
    mini.lineWidth = 14;
    mini.strokeStyle = "#ffc873";
    mini.stroke();
  }
  const goal = post.job?.stop ?? (mode==="trial" ? trials.gate : null);
  if (goal) {
    // Hold distant destinations at the rim.
    const dx = goal.x-car.x, dy = goal.y-car.y, far = Math.max(1,Math.hypot(dx,dy)/(reach*0.88));
    mini.beginPath();
    mini.arc(car.x+dx/far,car.y+dy/far,62,0,7);
    mini.fillStyle = "#ff6a2b";
    mini.fill();
    mini.lineWidth = 18;
    mini.strokeStyle = "#fff";
    mini.stroke();
  }
  drawArrow(mini,car.x,car.y,car.angle,11);
  mini.restore();
}

// Arrows flow along the road ahead towards the next destination.
function drawGuide(route,along,color) {
  const seconds = atmosphere.seconds, flow = (seconds*46)%34;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  for (let d=44+flow; d<430; d+=34) {
    if (along+d>route.length-12) break;
    const p = route.sample(along+d), angle = route.heading(along+d,14);
    ctx.save();
    ctx.translate(p.x,p.y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-5.5,3.5);
    ctx.lineTo(0,-2.5);
    ctx.lineTo(5.5,3.5);
    ctx.globalAlpha = Math.min(1,(d-40)/40)*(1-d/440)*0.95;
    ctx.strokeStyle = "#0a1a2c";
    ctx.lineWidth = 4.8;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawTarget({x,y}) {
  const seconds = atmosphere.seconds, pulse = (seconds*0.8)%1;
  ctx.save();
  ctx.translate(x,y);
  ctx.fillStyle = "#ffb84d26";
  ctx.beginPath(); ctx.arc(0,0,33,0,7); ctx.fill();
  ctx.strokeStyle = "#ffcf7f";
  ctx.lineWidth = 2;
  ctx.globalAlpha = 1-pulse;
  ctx.beginPath(); ctx.arc(0,0,33+pulse*18,0,7); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.rotate(seconds*0.5);
  ctx.setLineDash([13,7.7]);
  ctx.lineWidth = 2.8;
  ctx.beginPath(); ctx.arc(0,0,33,0,7); ctx.stroke();
  ctx.restore();
}

function drawMarks() {
  const {x,y,w,h} = view, layers = [new Path2D(),new Path2D(),new Path2D()];
  for (const item of marks) {
    if (item.ax===undefined || item.bx<x-12 || item.by<y-12 || item.bx>x+w+12 || item.by>y+h+12) continue;
    const layer = layers[item.snow ? 2 : item.heavy ? 1 : 0];
    layer.moveTo(item.ax,item.ay);
    layer.lineTo(item.bx,item.by);
  }
  ctx.lineCap = "round";
  for (const [i,color,width] of [[0,"#e8effc30",0.95],[1,"#0e142273",1.3],[2,"#6574a07a",1.5]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(layers[i]);
  }
}

function drawCar(x,y,angle,shadow=true) {
  ctx.save();
  ctx.translate(x,y);
  // The painted sun sits to the left, so shadows fall right and down.
  if (shadow) {
    ctx.save();
    ctx.translate(1.3,1.5);
    ctx.rotate(angle);
    ctx.scale(carSize,carSize);
    ctx.fillStyle = "#171b3b85";
    ctx.beginPath();
    ctx.roundRect(-7.4,1-car.model.length/2,14.8,car.model.length-1,4);
    ctx.fill();
    ctx.restore();
  }
  // A touch of body roll sells the weight without leaving the top-down view.
  const roll = clamp((car.yawRate ?? 0)*Math.hypot(car.vx,car.vy)*0.018,-0.9,0.9);
  ctx.rotate(angle);
  ctx.scale(carSize,carSize);
  ctx.translate(-roll,0);
  ctx.drawImage(sprite,-9,-car.model.tall/2,18,car.model.tall);
  ctx.restore();
}

function carGlow(item,x,y,angle,length,brakes) {
  const s = Math.sin(angle), c = Math.cos(angle), {lights} = atmosphere, shown = item.alpha ?? 1;
  for (const side of [-1,1]) {
    const rx = x+c*side*3-s*(length/2-0.8), ry = y+s*side*3+c*(length/2-0.8);
    const fx = x+c*side*3+s*(length/2-1.1), fy = y+s*side*3-c*(length/2-1.1);
    if (lights>0.05 || brakes) atmosphere.glint(ctx,"red",rx,ry,brakes ? 7 : 4,(brakes ? 0.95 : 0.7*lights)*shown);
    if (lights>0.05) atmosphere.glint(ctx,"white",fx,fy,5,lights*0.85*shown);
  }
}

const sources = [];
function render(blend) {
  const {width:w, height:h} = canvas;
  if (exploringMap) return drawMap(w,h);
  const cx = previous.x + (car.x-previous.x)*blend;
  const cy = previous.y + (car.y-previous.y)*blend;
  const angle = previous.angle + (car.angle-previous.angle)*blend;
  const seconds = atmosphere.seconds, title = mode==="title";
  let zoom = 1.4*Math.max(Math.min(w,h)/420,Math.max(w,h)/765)/(1+camera.speed*0.004);
  if (handheld.matches && !title) zoom *= 0.95;  // Show more of the road on a small screen.
  let focusX = cx, focusY = cy;
  if (title) {
    // Drift over the old town and the fjord behind the title.
    zoom *= 0.92/1.4;
    focusX = (905+118*Math.sin(seconds*0.045))*scale;
    focusY = (512+58*Math.sin(seconds*0.071+0.8))*scale;
  } else if (photo) {
    zoom *= photo.zoom;
    focusX = photo.x;
    focusY = photo.y;
  } else {
    const leadX = previous.leadX+(camera.leadX-previous.leadX)*blend, leadY = previous.leadY+(camera.leadY-previous.leadY)*blend;
    focusX += clamp(leadX,-0.19*w/zoom,0.19*w/zoom);
    focusY += clamp(leadY,-0.15*h/zoom,0.15*h/zoom);
    if (camera.shake>0.1) {
      focusX += Math.sin(ticks*2.1)*camera.shake;
      focusY += Math.cos(ticks*2.7)*camera.shake;
    }
  }
  view.zoom = zoom;
  view.w = w/zoom;
  view.h = h/zoom;
  view.x = clamp(focusX-view.w/2,0,Math.max(0,worldWidth-view.w));
  view.y = clamp(focusY-view.h/2,0,Math.max(0,worldHeight-view.h));
  const {x,y} = view;
  if (!paused()) traffic.settle(blend);
  ctx.globalAlpha = 1;
  ctx.setTransform(zoom,0,0,zoom,-x*zoom,-y*zoom);
  terrain(x,y,view.w,view.h);
  atmosphere.drawWater(ctx,view);
  if (showBounds) drawBoundaries(zoom,-x*zoom,-y*zoom);
  drawMarks();
  lanterns.draw(ctx,view,seconds);
  if (!title) {
    if (mode==="trial") trials.drawGhost(ctx,sprite);
    traffic.draw(ctx);
    drawCar(cx,cy,angle);
  }
  const {lights} = atmosphere;
  for (const p of powder) {
    if (p.life>0) atmosphere.glint(ctx,"puff",p.x,p.y,p.size*1.7,Math.min(1,p.life/p.full*1.4)*0.4);
  }
  ctx.globalAlpha = 1;

  sources.length = 0;
  if (!title) {
    sources.push({x:cx,y:cy,size:40,power:0.42},{x:cx+Math.sin(angle)*3,y:cy-Math.cos(angle)*3,angle,size:195,power:1});
    for (const item of traffic.active) {
      sources.push({x:item.drawX+item.forwardX*2,y:item.drawY+item.forwardY*2,angle:item.angle+item.spin,size:135,power:0.8*item.alpha});
    }
  }
  for (const item of lanterns.items) {
    if (item.lit) sources.push({x:item.x,y:item.y,size:74+item.flare*90,power:0.85});
  }
  atmosphere.drawLight(ctx,view,sources);
  atmosphere.drawGlow(ctx,view,sources);
  // Keep the coupe readable under bright windows and in deep shade.
  if (!title && lights>0.05) {
    ctx.globalAlpha = 0.5*lights;
    drawCar(cx,cy,angle,false);
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const item of lanterns.items) {
    if (item.lit) atmosphere.glint(ctx,"gold",item.x,item.y-2,(13+item.flare*50)*(1+0.05*Math.sin(seconds*7+item.x)),0.45+0.5*lights+item.flare);
  }
  if (!title) {
    for (const item of traffic.active) carGlow(item,item.drawX,item.drawY,item.angle+item.spin,item.length,item.braking && item.speed>4);
    carGlow(car,cx,cy,angle,car.model.length*carSize,braking);
    if (worn().extra==="tree" && lights>0.1) {
      for (let i=0; i<9; i++) {
        const along = (9-i*1.8)*carSize, across = Math.sin(i*2.4)*(3.4-i*0.32)*carSize;
        atmosphere.glint(ctx,i%3 ? "gold" : i%2 ? "red" : "cyan",cx+Math.cos(angle)*across-Math.sin(angle)*along,
          cy+Math.sin(angle)*across+Math.cos(angle)*along,1.7,lights*(0.5+0.5*Math.sin(seconds*3+i*1.9)));
      }
    }
  }
  ctx.restore();
  if (post.job && !photo) {
    drawTarget(post.job.stop);
    drawGuide(post.job.route,post.job.along ?? 0,"#ffcf7f");
  }
  // Show which way the car will go while the thumb points somewhere.
  if (touchDrive.wish!==null && helper.line && (mode==="free" || tryout) && !photo) drawGuide(helper.line,helper.along,"#fff");
  if (mode==="trial" && !trials.finished && !photo) {
    trials.draw(ctx,seconds);
    drawGuide(trials.event.line,trialAlong,"#8bffea");
  }
  atmosphere.drawSky(ctx,view,detail);
  ctx.globalAlpha = 1;
}

const clockText = seconds => `${Math.floor(Math.max(0,seconds)/60)}:${String(Math.floor(Math.max(0,seconds)%60)).padStart(2,"0")}`;
const taskPanel = document.querySelector("#task"), chainPanel = document.querySelector("#chain");
const taskBar = document.querySelector("#task-bar b"), chainBar = document.querySelector("#chain i b"), dial = document.querySelector("#dial");
function updateReadouts() {
  ui.text("place",locationName(car.x/scale,car.y/scale));
  ui.text("sky",`${atmosphere.clock}  ${atmosphere.weather}`);
  const kmh = Math.hypot(car.vx,car.vy)*3.6;
  ui.text("speed",String(Math.round(kmh)));
  const forward = car.vx*Math.sin(car.angle)-car.vy*Math.cos(car.angle);
  ui.text("gear",forward<-0.5 ? "R" : kmh<1 ? "N" : car.model.electric ? "D" : String(sound.gear+1));
  dial.style.opacity = kmh<1 ? 0 : 1;
  dial.style.strokeDasharray = `${Math.min(100,kmh/1.15).toFixed(1)} 100`;
  ui.flag("sliding",Boolean(car.sliding));
  ui.text("kroner",profile.state.kroner.toLocaleString("en"));
  ui.text("lanterns",`${lanterns.count}/${lanterns.items.length}`);
  ui.node("keys").classList.toggle("gone",driven>260);
  ui.node("hold").classList.toggle("gone",driven>90 || touchDrive.held);

  const {job} = post, trial = mode==="trial";
  taskPanel.hidden = !job && !trial && !tryout;
  taskPanel.classList.toggle("run",trial);
  if (job) {
    const left = job.limit-job.elapsed;
    taskPanel.classList.toggle("late",left<0);
    ui.text("task-main",job.stop.name);
    ui.text("task-note",job.arriving ? "Stop in the ring" :
      `${Math.round(job.left/60)*10} m · ${left<0 ? "late" : clockText(left)}${job.condition<99.5 ? ` · parcel ${Math.round(job.condition)}%` : ""}`);
    taskBar.style.transform = `scaleX(${clamp(left/job.limit,0,1).toFixed(3)})`;
  } else if (trial) {
    const best = trials.event.best?.at(-1);
    taskPanel.classList.remove("late");
    ui.text("task-main",trials.format(trials.ticks));
    ui.text("task-note",trials.ticks ? `Gate ${trials.progress}` : best ? `Best ${trials.format(best)}` : handheld.matches ? "Hold to go" : "Drive to go");
    taskBar.style.transform = `scaleX(${clamp(trialAlong/trials.event.line.length,0,1).toFixed(3)})`;
  }
  if (tryout) {
    taskPanel.classList.remove("late");
    ui.text("task-main",`${Math.max(0,Math.ceil(tryout.left))} s`);
    ui.text("task-note",tryout.moving ? "Test drive" : handheld.matches ? "Hold to go" : "Drive to go");
    taskBar.style.transform = `scaleX(${clamp(tryout.left/30,0,1).toFixed(3)})`;
  }
  chainPanel.hidden = style.points<60;
  if (!chainPanel.hidden) {
    ui.text("chain-points",style.points.toLocaleString("en"));
    ui.text("chain-multiplier",style.multiplier>1 ? `×${style.multiplier}` : "");
    chainBar.style.transform = `scaleX(${style.left.toFixed(3)})`;
  }
}

// Trade sharpness and flakes for smoothness if this device falls behind. Some displays
// simply refresh slowly, so a step down that gains nothing is undone and not repeated.
function setPicture(choice) {
  pixelCap = choice==="sharp" ? 2560 : choice==="smooth" ? 1000 : 1600;
  detail = choice==="smooth" ? 0.5 : 1;
  Object.assign(quality,{count:0,total:0,before:0,settled:choice!=="auto"});
  resize();
}
const quality = {count:0, total:0, before:0, settled:false};
function watchPace(gap) {
  if (quality.settled || gap>250 || paused()) return;
  quality.total += gap;
  if (++quality.count<150) return;
  const average = quality.total/quality.count;
  quality.count = quality.total = 0;
  if (quality.before && average>quality.before*0.93) {
    pixelCap = Math.round(pixelCap/0.8);
    detail /= 0.75;
    quality.settled = true;
    resize();
  } else if (average>21 && pixelCap>800) {
    quality.before = average;
    pixelCap = Math.round(pixelCap*0.8);
    detail *= 0.75;
    resize();
  } else if (average<=21) quality.before = 0;
}

preferences();

let last = 0, elapsed = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  watchPace(now-last);
  elapsed += Math.min((now-last)/1000,0.1);
  last = now;
  readGamepad();
  while (elapsed >= dt) {
    step();
    elapsed -= dt;
  }
  if (dirty) {
    render(paused() ? 1 : elapsed/dt);
    if (mode!=="title" && !exploringMap) {
      updateReadouts();
      if (frames++%2===0) drawMinimap();
    }
  }
  ui.flag("paused",paused());
  if (ui.paneled) ui.drawShowroom(exhibit,exhibitLength,now/1000);
  sound.update(car,throttle,paused(),atmosphere);
  dirty = false;
}
Promise.all([overview,...Object.values(art).flatMap(({car,body}) => [car,body])].map(image => image.decode())).then(() => {
  painter = createPainter(art);
  traffic.setLooks(painter);
  repaint();
  ui.refresh();
  last = performance.now();
  requestAnimationFrame(frame);
}).catch(() => { document.querySelector("#title p").textContent = "The artwork could not be loaded. Keep the assets folder beside this page."; });
