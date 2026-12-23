"use strict";
// Drives the real physics around every trial and a chain of parcels without a browser.
// Run everything with `node tests/drive.js`, or one part: roads, trials, addresses, parcels, places, traffic, busy, hold, holdruns.
const fs = require("fs"), path = require("path");
const {spawn} = require("child_process");
const parts = ["roads","trials","addresses","parcels","places","traffic","busy","hold","holdruns"], part = process.argv[2];
if (!part) {
  // Parts are independent, so each gets its own process.
  for (const name of parts) {
    spawn(process.execPath,[__filename,name],{stdio:"inherit"}).on("exit",code => { if (code) process.exitCode = 1; });
  }
  return;
}
const root = path.join(__dirname,"..");
const files = ["profile","region","roads","handling","navigator","trials","activities","traffic"];
const source = files.map(name => fs.readFileSync(path.join(root,name+".js"),"utf8")).join("\n");
globalThis.addEventListener ??= () => {};
const g = new Function(source.replaceAll('"use strict";',"")+`
return {paths,corridors,worldWidth,worldHeight,createRoads,createRoute,createNavigator,createTrials,createAddresses,createPost,createStyle,createLanterns,createTraffic,cars,drive,follow};`)();
const network = g.createRoads(g.paths,g.corridors,g.worldWidth,g.worldHeight);
const navigator = g.createNavigator(g.paths);
const stops = g.createAddresses(navigator);
let failures = 0;
const check = (ok,message) => { if (!ok) { failures++; console.log("FAIL",message); } };
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));

// Pure pursuit with corner braking. `pace` scales cornering confidence.
// Like a player, it backs up when it stands facing the wrong way.
function pilot(car,route,along,pace,stopAt=Infinity) {
  const speed = Math.hypot(car.vx,car.vy);
  const aim = route.sample(along+24+speed*1.5);
  const error = wrap(Math.atan2(aim.x-car.x,car.y-aim.y)-car.angle);
  if (speed<2 && Math.abs(error)>0.9) car.stalled = (car.stalled ?? 0)+1;
  else if (!car.backing) car.stalled = 0;
  if (car.stalled>20) { car.backing = 60; car.stalled = 0; }
  if (car.backing) {
    car.backing--;
    return {turn:-Math.sign(error), pedal:-1};
  }
  let limit = Math.abs(error)>1.2 ? 4 : 40;
  for (let d=10; d<170; d+=16) {
    const bend = Math.abs(wrap(route.heading(along+d+14,12)-route.heading(along+d-14,12)))/28;
    const corner = Math.sqrt(pace/Math.max(bend,1e-4));
    limit = Math.min(limit,Math.sqrt(corner**2+2*9*Math.max(0,d-20)/6));
  }
  limit = Math.min(limit,Math.sqrt(Math.max(0,stopAt-along-8)*2*8/6));
  return {turn:Math.max(-1,Math.min(1,error*3.2)), pedal:speed<limit ? 1 : speed>limit+1.2 ? -1 : 0};
}
const fresh = ({x,y,angle=0}) => ({x,y,angle,vx:0,vy:0,steer:0,yawRate:0,shoulder:false,snow:0,bank:0});

if (part === "roads") {
// Every road joins the network, stays clear of the bank on its painted centre line, and can be driven both ways.
const reached = new Set([0]), queue = [0];
while (queue.length) for (const {to} of navigator.nodes[queue.pop()].links) if (!reached.has(to)) { reached.add(to); queue.push(to); }
let first = 0, slowest = Infinity, tightest = Infinity;
g.paths.forEach((road,index) => {
  check(reached.has(first),"road "+index+" joins the network");
  first += road.length;
  const line = g.createRoute(road);
  for (let d=0; d<=line.length; d+=6) {
    const p = line.sample(d), car = fresh(p);
    network.constrain(car,1/60);
    check(Math.hypot(car.x-p.x,car.y-p.y)<0.01 && car.bank<0.35,"road "+index+" is open at "+(p.x/3.6).toFixed(0)+", "+(p.y/3.6).toFixed(0));
  }
  for (const corridor of g.corridors[index]) tightest = Math.min(tightest,corridor[2]);
  if (line.length<150) return;
  for (const route of [line,g.createRoute(road.slice().reverse())]) {
    const car = fresh({...route.sample(0),angle:route.heading(12,10)});
    let along = 0, ticks = 0;
    for (; ticks<60*60 && along<route.length-20; ticks++) {
      const on = route.project(car.x,car.y);
      if (Math.abs(on.distance-along)<60) along = on.distance;
      const {turn,pedal} = pilot(car,route,along,1.6);
      g.drive(car,turn,pedal,false,1/60);
      network.constrain(car,1/60);
    }
    check(along>=route.length-20,"road "+index+" can be driven to its end, stuck at "+(car.x/3.6).toFixed(0)+", "+(car.y/3.6).toFixed(0));
    if (route.length>600) slowest = Math.min(slowest,route.length/(ticks/60));
  }
});
console.log("Roads",g.paths.length,"narrowest limit",tightest.toFixed(1)+" units each side, slowest long road",slowest.toFixed(0)+" units/s");
}

if (part === "trials") {
const trials = g.createTrials(g.paths);
for (const event of trials.events) {
  const times = [];
  for (const pace of [1.1,1.9,2.7,3.5]) {
    const car = fresh(trials.begin(event.id));
    let finish = null, along = 0;
    for (let i=0; i<60*180 && !finish; i++) {
      const on = event.line.project(car.x,car.y);
      // Closed loops share their start and finish, so only accept nearby progress.
      if (Math.abs(on.distance-along)<120) along = on.distance;
      else along += Math.hypot(car.vx,car.vy)/10;
      const {turn,pedal} = pilot(car,event.line,along,pace);
      g.drive(car,turn,pedal,false,1/60);
      network.constrain(car,1/60);
      const result = trials.step(car,pedal);
      if (result?.type === "finish") finish = result;
    }
    times.push(finish ? finish.ticks/60 : NaN);
  }
  check(times.some(Number.isFinite),event.name+" can be finished");
  const best = Math.min(...times.filter(Number.isFinite));
  check(best<event.medals[2],event.name+" bronze is within reach of the pilot");
  console.log(event.name.padEnd(16),Math.round(event.line.length)+" units",event.gates.length+" gates","pilot",times.map(t => t.toFixed(1)).join(" / "),"medals",event.medals.join("/"));
}

}

// Every address must be reachable from every other one.
if (part === "addresses") {
let routes = 0;
for (const from of stops) for (const to of stops) {
  if (from===to) continue;
  routes++;
  check(navigator.route(from.x,from.y,to.node),from.name+" to "+to.name);
}
console.log("Address routes",routes);

}

if (part === "parcels") {
const post = g.createPost(navigator,stops);
const car = fresh({x:733*3.6,y:620.3*3.6,angle:Math.PI/2});
let onTime = 0, delivered = 0, hardest = 0;
for (let n=0; n<14; n++) {
  const job = post.next(car,n%7);
  if (!job) { check(false,"a parcel is offered"); break; }
  let result = null;
  // Turn the car towards the route, as a player would before setting off.
  car.angle = job.route.heading(12,10);
  for (let i=0; i<60*120 && !result; i++) {
    const {turn,pedal} = pilot(car,job.route,job.along ?? 0,1.9,job.route.length);
    g.drive(car,turn,pedal,false,1/60);
    network.constrain(car,1/60);
    result = post.step(car,1/60);
  }
  check(result,"parcel for "+job.stop.name+" arrives");
  if (!result) { console.log("  stuck",car.x/3.6,car.y/3.6); Object.assign(car,fresh(job.stop)); post.cancel(); continue; }
  delivered++;
  onTime += result.onTime;
  hardest = Math.max(hardest,result.seconds/job.limit);
  if (!result.onTime) console.log("  late",job.stop.name,result.seconds.toFixed(1),"limit",job.limit,"length",Math.round(job.total));
}
console.log("Parcels",delivered,"on time",onTime,"slowest share of limit",hardest.toFixed(2));

}

if (part === "places") {
const lanterns = g.createLanterns(g.paths,network);
for (const [id,lantern] of lanterns.items.entries()) {
  // The driving limits must allow the car within the 30-unit trigger.
  const near = fresh(network.nearest(lantern.x,lantern.y));
  network.constrain(near,1/60);
  check(Math.hypot(near.x-lantern.x,near.y-lantern.y)<28,"lantern "+id+" can be reached");
}
console.log("Lanterns",lanterns.items.length);

}

if (part === "traffic") {
const traffic = g.createTraffic(navigator,stops);
let most = 0, broken = false;
const parked = fresh({x:1009*3.6,y:611*3.6});
for (let i=0; i<60*40; i++) {
  traffic.step(1/60,parked,true);
  most = Math.max(most,traffic.active.length);
  broken ||= traffic.active.some(v => !Number.isFinite(v.x+v.y+v.speed)) || !Number.isFinite(parked.x+parked.vx);
}
check(!broken,"traffic stays finite");
check(most>=6,"traffic fills the town");
console.log("Traffic peak",most);
}

if (part === "busy") {
// The pilot never steers around anyone, so this proves that stand-offs clear by themselves.
const traffic = g.createTraffic(navigator,stops), post = g.createPost(navigator,stops);
const car = fresh({x:733*3.6,y:620.3*3.6,angle:Math.PI/2});
let knocks = 0, slowest = 0;
for (let n=0; n<20; n++) {
  const job = post.next(car,n%7);
  car.angle = job.route.heading(12,10);
  let result = null, still = 0, longest = 0;
  for (let i=0; i<60*90 && !result; i++) {
    const {turn,pedal} = pilot(car,job.route,job.along ?? 0,1.6,job.route.length);
    if (traffic.step(1/60,car,true).hit>2.6) knocks++;
    g.drive(car,turn,pedal,false,1/60);
    network.constrain(car,1/60);
    still = Math.hypot(car.vx,car.vy)<1.5 ? still+1/60 : 0;
    longest = Math.max(longest,still);
    result = post.step(car,1/60);
  }
  slowest = Math.max(slowest,longest);
  check(result && longest<9,"busy parcel for "+job.stop.name+", still for "+longest.toFixed(1)+" s");
  if (!result) { post.cancel(); Object.assign(car,fresh(job.stop)); }
}
console.log("Busy parcels 20, knocks",knocks,"longest stand-off",slowest.toFixed(1)+" s");
}
// Phone driving: a thumb that points down the road, moves about seven times a second and lets go to stop.
function pull(car,route,along,cap,state,stopAt=Infinity,pace=1.7) {
  const speed = Math.hypot(car.vx,car.vy), forward = car.vx*Math.sin(car.angle)-car.vy*Math.cos(car.angle);
  if (state.tick++%8===0) {
    const aim = route.sample(along+22+speed*1.6);
    state.wish = Math.atan2(aim.x-car.x,car.y-aim.y);
    // Let go before a bend that is too tight for the speed, and at the stop.
    let limit = Infinity;
    for (let d=20; d<150; d+=14) {
      const bend = Math.abs(wrap(route.heading(along+d+14,12)-route.heading(along+d-14,12)))/28;
      limit = Math.min(limit,Math.sqrt(Math.max(5,Math.sqrt(pace/Math.max(bend,1e-4)))**2+2*8*Math.max(0,d-20)/6));
    }
    state.held = speed<limit+1 && speed*speed/2/12*6<stopAt-along-4;
  }
  const plan = state.held ? g.follow(car,state.wish,cap,1/60) : {turn:0,pedal:speed<0.8 ? 0 : -0.75*Math.sign(forward),slide:false,spin:0};
  if (!state.held && speed<0.8) car.vx = car.vy = 0;
  car.angle += plan.spin;
  if (plan.pedal || car.vx || car.vy) g.drive(car,plan.turn,plan.pedal,plan.slide,1/60);
  network.constrain(car,1/60);
}

if (part === "hold") {
const post = g.createPost(navigator,stops), car = fresh({x:733*3.6,y:620.3*3.6,angle:Math.PI/2});
let onTime = 0, share = 0, scraped = 0, slides = 0, ticks = 0, distance = 0;
for (let n=0; n<30; n++) {
  const job = post.next(car,n%7), state = {tick:0,wish:null,held:true};
  let result = null;
  for (let i=0; i<60*150 && !result; i++) {
    pull(car,job.route,job.along ?? 0,19,state,job.route.length);
    result = post.step(car,1/60);
    ticks++; scraped += car.bank>0.6; slides += Boolean(car.sliding); distance += Math.hypot(car.vx,car.vy)/60;
  }
  check(result,"thumb parcel for "+job.stop.name+" arrives, at "+(car.x/3.6).toFixed(0)+", "+(car.y/3.6).toFixed(0));
  if (!result) { post.cancel(); Object.assign(car,fresh(job.stop)); continue; }
  onTime += result.onTime;
  share = Math.max(share,result.seconds/job.limit);
}
check(onTime>=27,"thumb parcels are on time");
check(scraped/ticks<0.15,"thumb steering mostly stays off the banks");
console.log("Thumb parcels 30, on time",onTime,"slowest share of limit",share.toFixed(2),"average",(distance/ticks*60*3.6).toFixed(0)+" km/h, on a bank",(scraped/ticks*100).toFixed(1)+"%, sliding",(slides/ticks*100).toFixed(1)+"%");
// Pulling straight back turns the car round where it stands.
const round = fresh(network.nearest(733*3.6,620.3*3.6)), from = round.angle;
for (let i=0; i<90; i++) { const plan = g.follow(round,from+Math.PI,19,1/60); round.angle += plan.spin; if (plan.pedal) g.drive(round,plan.turn,plan.pedal,plan.slide,1/60); }
check(Math.cos(round.angle-from)<-0.9,"pulling back turns the car round");
}

if (part === "holdruns") {
const trials = g.createTrials(g.paths);
for (const model of g.cars) for (const event of trials.events) {
  // A calm, a brisk and a brave thumb. The best of the three has to earn a medal.
  let best = Infinity;
  for (const pace of [2.2,4,5.5]) {
    const car = {...fresh(trials.begin(event.id)),model}, state = {tick:0,wish:null,held:true};
    let finish = null, along = 0;
    for (let i=0; i<60*150 && !finish; i++) {
      const on = event.line.project(car.x,car.y);
      if (Math.abs(on.distance-along)<200) along = on.distance;
      pull(car,event.line,along,model.cruise*1.3,state,Infinity,pace);
      const result = trials.step(car,1);
      if (result?.type === "finish") finish = result;
    }
    if (finish) best = Math.min(best,finish.ticks/60);
  }
  check(best<=event.medals[2],model.name+" on "+event.name+" earns a medal by thumb, "+best.toFixed(1)+" s");
  console.log(model.name.padEnd(15),event.name.padEnd(16),best.toFixed(1),["gold","silver","bronze"][event.medals.findIndex(m => best<=m)] ?? "no medal");
}
}
console.log(part+":",failures ? failures+" failed" : "passed");
process.exitCode = failures ? 1 : 0;
