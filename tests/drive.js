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
const files = ["profile","region","roads","handling","navigator","trials","activities","traffic","helper"];
const source = files.map(name => fs.readFileSync(path.join(root,name+".js"),"utf8")).join("\n");
globalThis.addEventListener ??= () => {};
const g = new Function(source.replaceAll('"use strict";',"")+`
return {paths,corridors,worldWidth,worldHeight,createRoads,createRoute,createNavigator,createTrials,createAddresses,createPost,createStyle,createLanterns,createTraffic,createHelper,cars,drive};`)();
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
// Phone driving: a thumb rests on the screen and never moves.
function hold(car,helper,options) {
  const help = helper.step(car,1/60,options);
  car.angle += help.spin;
  const {vx,vy} = car;
  if (help.pedal || vx || vy) g.drive(car,help.turn,help.pedal,help.slide,1/60);
  network.constrain(car,1/60);
  return help;
}

if (part === "hold") {
const helper = g.createHelper(g.paths,navigator), traffic = g.createTraffic(navigator,stops);
let still = 0, longest = 0, knocks = 0, scraped = 0, ticks = 0, distance = 0, slides = 0;
// Free drive from every address, holding all the time.
for (const stop of stops) {
  const near = network.nearest(stop.x,stop.y), car = fresh({x:near.x,y:near.y,angle:near.angle});
  helper.clear();
  still = 0;
  for (let i=0; i<60*40; i++) {
    if (traffic.step(1/60,car,true).hit>2.6) knocks++;
    hold(car,helper,{cap:19,others:traffic.active});
    const speed = Math.hypot(car.vx,car.vy);
    still = speed<1 ? still+1/60 : 0;
    longest = Math.max(longest,still);
    scraped += car.bank>0.6; slides += Boolean(car.sliding); distance += speed/60; ticks++;
  }
}
check(longest<6,"holding keeps the car moving, still for "+longest.toFixed(1)+" s");
check(scraped/ticks<0.04,"holding stays off the banks");
console.log("Hold: average",(distance/ticks*60*3.6).toFixed(0)+" km/h, on a bank",(scraped/ticks*100).toFixed(1)+"%, sliding",(slides/ticks*100).toFixed(1)+"%, knocks",knocks,"in",Math.round(ticks/3600)+" min, longest wait",longest.toFixed(1)+" s");

// Every parcel arrives without any steering, traffic included.
const post = g.createPost(navigator,stops), car = fresh({x:733*3.6,y:620.3*3.6,angle:Math.PI/2});
let onTime = 0, share = 0;
helper.clear();
for (let n=0; n<30; n++) {
  const job = post.next(car,n%7);
  let result = null;
  for (let i=0; i<60*150 && !result; i++) {
    traffic.step(1/60,car,true);
    hold(car,helper,{cap:19,others:traffic.active,route:job.route,progress:job.along ?? 0,stop:true});
    result = post.step(car,1/60);
  }
  check(result,"held parcel for "+job.stop.name+" arrives, at "+(car.x/3.6).toFixed(0)+", "+(car.y/3.6).toFixed(0));
  if (!result) { post.cancel(); Object.assign(car,fresh(job.stop)); helper.clear(); continue; }
  onTime += result.onTime;
  share = Math.max(share,result.seconds/job.limit);
}
check(onTime>=27,"held parcels are on time");
console.log("Held parcels 30, on time",onTime,"slowest share of limit",share.toFixed(2));
}

if (part === "holdruns") {
const trials = g.createTrials(g.paths), helper = g.createHelper(g.paths,navigator);
for (const model of g.cars) for (const event of trials.events) {
  const car = {...fresh(trials.begin(event.id)),model};
  helper.clear();
  let finish = null, along = 0;
  for (let i=0; i<60*150 && !finish; i++) {
    const on = event.line.project(car.x,car.y);
    if (Math.abs(on.distance-along)<200) along = on.distance;
    const {pedal} = hold(car,helper,{route:event.line,progress:along,pace:2.7});
    const result = trials.step(car,pedal);
    if (result?.type === "finish") finish = result;
  }
  check(finish?.medal,model.name+" on "+event.name+" earns a medal by holding");
  console.log(model.name.padEnd(15),event.name.padEnd(16),finish ? (finish.ticks/60).toFixed(1)+" "+finish.medal : "unfinished");
}
}
console.log(part+":",failures ? failures+" failed" : "passed");
process.exitCode = failures ? 1 : 0;
