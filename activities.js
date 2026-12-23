"use strict";

// Everything optional in free driving: parcels, slides and lanterns.
const addresses = [
  ["Harbour post office",1000,455], ["Ferry quay",944,484], ["Fish hall",892,571], ["Canal warehouse",905,609],
  ["Kittiwake cottage",690,614], ["The boathouse",843,639], ["Junction cabins",443,602], ["West cove",36,704],
  ["Vestvik pier",92,183], ["Vestvik chapel",222,287], ["Net loft",95,231], ["Birch hollow",361,16],
  ["Upper fjell cabins",430,104], ["Woodcutter's hut",512,132], ["Cliff end",472,281], ["Hayloft farm",754,279],
  ["North shore lookout",908,343], ["Cove house",650,425], ["Summit lodge",1490,119], ["Ski patrol hut",1492,137],
  ["Quarry office",1242,374], ["River farm",1576,510], ["Eastgate",1576,473], ["Skarn farm",1576,750],
  ["Lake track",1444,702], ["South valley croft",960,983], ["The old mill",930,748], ["Elvegard",1199,785],
  ["Sawmill",1104,725], ["Bakehouse row",1153,408]
];

function createAddresses(navigator) {
  return addresses.map(([name,x,y]) => {
    const node = navigator.nearestNode(x*3.6,y*3.6);
    return {name, node, x:navigator.nodes[node].x, y:navigator.nodes[node].y, width:navigator.nodes[node].width};
  });
}

function createPost(navigator,stops) {
  let job = null, previous = null, stray = 0, held = false;

  // Doubling back costs a few seconds, so parcels allow for each hairpin on the way.
  function hairpins(route) {
    let count = 0;
    for (let d=40; d<route.length-40; d+=10) {
      const turn = route.heading(d+30,12)-route.heading(d-30,12);
      if (Math.cos(turn)<-0.17) { count++; d += 80; }
    }
    return count;
  }

  function next(car,streak=0) {
    const choices = [];
    for (const stop of stops) {
      const direct = Math.hypot(stop.x-car.x,stop.y-car.y);
      if (stop===previous || direct<420 || direct>1900) continue;
      choices.push(stop);
    }
    // A few tries keep early parcels short and later ones adventurous.
    let best = null;
    const wanted = 1100+Math.min(streak,6)*260+Math.random()*500;
    for (let i=0; i<9 && choices.length; i++) {
      const [stop] = choices.splice(Math.floor(Math.random()*choices.length),1);
      const route = navigator.route(car.x,car.y,stop.node);
      if (!route) continue;
      // Prefer roads ahead, so a new parcel seldom begins with a three-point turn.
      const behind = Math.cos(route.heading(26,14)-car.angle)<0;
      const fit = Math.abs(route.length-wanted)+(behind ? 1500 : 0);
      if (!best || fit<best.fit) best = {stop,route,fit};
    }
    if (!best) return null;
    const {stop,route} = best;
    job = {
      stop, route, left:route.length, total:route.length, condition:100, elapsed:0, style:0,
      limit:Math.round(route.length/74+12+hairpins(route)*2.5), arriving:false
    };
    previous = stop;
    stray = 0;
    return job;
  }

  function step(car,dt) {
    if (!job || held) return null;
    if (job.elapsed || car.vx || car.vy) job.elapsed += dt;
    const on = job.route.project(car.x,car.y);
    job.left = job.route.length-on.distance;
    job.along = on.distance;
    stray = on.gap>70 ? stray+dt : 0;
    if (stray>0.8) {
      const route = navigator.route(car.x,car.y,job.stop.node);
      if (route) job.route = route;
      stray = 0;
    }
    const gap = Math.hypot(car.x-job.stop.x,car.y-job.stop.y);
    job.arriving = gap<130;
    if (gap>34 || Math.hypot(car.vx,car.vy)>3.2) return null;
    const done = job, onTime = done.elapsed<=done.limit;
    job = null;
    const base = 25+done.total/40;
    const reward = base*(done.condition/100)*(onTime ? 1.5 : 1)+Math.min(60,done.style/120);
    return {stop:done.stop, onTime, condition:Math.round(done.condition), reward, seconds:done.elapsed};
  }

  return {
    next, step,
    cancel() { job = null; },
    damage(amount) { if (job && !held) job.condition = Math.max(10,job.condition-amount); },
    style(points) { if (job && !held) job.style += points; },
    hold(value) { held = value; },  // Set a parcel aside during a test drive.
    get job() { return held ? null : job; }
  };
}

// Chain slides and close passes. A hard knock loses the chain, a calm moment banks it.
function createStyle() {
  let points = 0, multiplier = 1, held = 0, idle = 0, passes = 0;
  const grace = 1.5;
  function clear() { points = held = idle = passes = 0; multiplier = 1; }
  function step(car,dt) {
    if (car.sliding) {
      const speed = Math.hypot(car.vx,car.vy);
      const sin = Math.sin(car.angle), cos = Math.cos(car.angle);
      const slip = Math.abs(Math.atan2(car.vx*cos+car.vy*sin,Math.abs(car.vx*sin-car.vy*cos)));
      held += dt;
      idle = 0;
      multiplier = Math.min(8,1+Math.floor(held/1.4)+passes);
      points += Math.min(1,slip/0.7)*speed*dt*13*multiplier;
    } else if (points) {
      idle += dt;
      if (idle>grace) {
        const banked = Math.round(points);
        clear();
        return banked;
      }
    }
    return 0;
  }
  return {
    step, clear,
    near() {
      passes++;
      idle = 0;
      multiplier = Math.min(8,multiplier+1);
      points += 150*multiplier;
    },
    lose() { const lost = Math.round(points); clear(); return lost; },
    get points() { return Math.round(points); },
    get multiplier() { return multiplier; },
    get left() { return points ? 1-idle/grace : 0; }
  };
}

function createLanterns(paths,network) {
  // Road index and position along it. Most reward taking the smaller turning.
  const places = [
    [2,0.9],[3,0.6],[6,0.9],[8,0.98],[9,0.9],[11,0.95],[13,0.93],[14,0.9],[15,0.92],[16,0.55],[16,0.97],[17,0.97],
    [19,0.9],[20,0.5],[20,0.96],[12,0.62],[1,0.95],[33,0.9],[29,0.7],[44,0.62],[45,0.5],[45,0.96],[46,0.95],[50,0.9],
    [51,0.9],[54,0.95],[55,0.6],[60,0.95],[61,0.6],[61,0.97]
  ];
  const items = places.map(([index,share]) => {
    const p = createRoute(paths[index]);
    const {x,y,width,angle} = p.sample(p.length*share);
    const side = index%2 ? 1 : -1, offset = Math.max(3,width*0.72);
    return {x:x+Math.cos(angle)*side*offset, y:y+Math.sin(angle)*side*offset, lit:false, flare:0};
  });
  for (const id of profile.state.lanterns) if (items[id]) items[id].lit = true;

  function step(car,dt) {
    let found = null;
    items.forEach((item,id) => {
      item.flare = Math.max(0,item.flare-dt*0.7);
      if (item.lit || Math.hypot(item.x-car.x,item.y-car.y)>30) return;
      item.lit = true;
      item.flare = 1;
      profile.state.lanterns.push(id);
      profile.save();
      found = item;
    });
    return found;
  }

  function draw(ctx,view,seconds) {
    for (const item of items) {
      if (item.x<view.x-30 || item.y<view.y-30 || item.x>view.x+view.w+30 || item.y>view.y+view.h+30) continue;
      ctx.save();
      ctx.translate(item.x,item.y);
      ctx.scale(0.75,0.75);
      if (!item.lit) {
        const pulse = (seconds*0.55)%1;
        ctx.strokeStyle = "#ffe0a0";
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = (1-pulse)*0.75;
        ctx.beginPath(); ctx.arc(0,0,6+pulse*15,0,7); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = "#1a2136";
      ctx.beginPath(); ctx.ellipse(2.2,3.4,5.8,3.6,0,0,7); ctx.fill();
      ctx.fillStyle = "#2c2f3d";
      ctx.beginPath(); ctx.roundRect(-4.2,-7,8.4,11,1.6); ctx.fill();
      ctx.fillStyle = item.lit ? "#ffd27d" : "#6f7c95";
      ctx.beginPath(); ctx.roundRect(-2.8,-5,5.6,7,1); ctx.fill();
      ctx.fillStyle = "#eef3fb";
      ctx.beginPath(); ctx.ellipse(0,-7.2,5.2,2.2,0,0,7); ctx.fill();
      ctx.restore();
    }
  }

  return {items, step, draw, get count() { return items.filter(item => item.lit).length; }};
}
