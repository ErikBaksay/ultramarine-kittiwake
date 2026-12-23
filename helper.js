"use strict";

// Driving help. It follows the road, eases off before bends, keeps to its lane and passes slow drivers.
// The player only says "go" and, at a junction, which way.
function createHelper(paths, navigator) {
  const {nodes} = navigator, twoLane = 14.9, reach = 260;
  const segments = [];
  let id = 0;
  for (const path of paths) {
    for (let i=1; i<path.length; i++) segments.push([id+i-1,id+i]);
    id += path.length;
  }
  const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
  const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
  let line = null, along = 0, dead = false, age = 0, turning = null, detour = 0, passing = 0, sliding = 0, room = 0, joined = null;

  function clear() {
    line = turning = joined = null;
    along = age = detour = passing = sliding = room = 0;
    dead = false;
  }

  // Look down every road ahead and keep the one that best matches the wanted direction.
  function plan(car,facing,wish,strength) {
    let start = null, least = Infinity;
    for (const [a,b] of segments) {
      const {x,y} = nodes[a], dx = nodes[b].x-x, dy = nodes[b].y-y, length = Math.hypot(dx,dy) || 1;
      const t = clamp(((car.x-x)*dx+(car.y-y)*dy)/(length*length),0,1);
      const px = x+dx*t, py = y+dy*t, gap = Math.hypot(car.x-px,car.y-py);
      if (gap>least) continue;
      const cost = gap+14*(1-Math.abs(Math.sin(facing)*dx-Math.cos(facing)*dy)/length);
      if (cost<least) { least = cost; start = {a,b,t,length,x:px,y:py}; }
    }
    const cost = new Map(), from = new Map(), done = new Set(), open = new Set(), leaves = [];
    for (const [node,value] of [[start.a,start.t*start.length],[start.b,(1-start.t)*start.length]]) { cost.set(node,value); open.add(node); }
    while (open.size) {
      let node = -1;
      for (const item of open) if (node<0 || cost.get(item)<cost.get(node)) node = item;
      open.delete(node);
      done.add(node);
      const value = cost.get(node);
      let grew = false;
      if (value<reach) for (const {to} of nodes[node].links) {
        if (done.has(to)) continue;
        const next = value+Math.hypot(nodes[to].x-nodes[node].x,nodes[to].y-nodes[node].y);
        if (next>=(cost.get(to) ?? Infinity)) continue;
        cost.set(to,next); from.set(to,node); open.add(to);
        grew = true;
      }
      if (!grew) leaves.push(node);
    }
    let best = null;
    const old = line?.sample(along+130);
    for (const leaf of leaves) {
      const points = [];
      for (let node=leaf; node!==undefined; node=from.get(node)) {
        const {x,y,width} = nodes[node], next = points.at(-1);
        if (!next || Math.hypot(next[0]-x,next[1]-y)>1) points.push([x,y,width]);
      }
      points.push([start.x,start.y,nodes[start.a].width]);
      const route = createRoute(points.reverse());
      if (route.length<6) continue;
      const first = route.sample(34), bend = Math.abs(wrap(Math.atan2(first.x-start.x,start.y-first.y)-facing));
      if (bend>1.9) continue;
      const far = route.sample(110), way = Math.atan2(far.x-start.x,start.y-far.y);
      const end = cost.get(leaf)<reach && new Set(nodes[leaf].links.map(link => link.to)).size<2;
      let score = 0.5*bend+0.25*Math.abs(wrap(way-facing))+(end ? 0.9 : cost.get(leaf)<reach ? 0.3 : 0)+(far.width<twoLane ? 0.3 : 0);
      if (wish!==null) score += strength*Math.abs(wrap(way-wish));
      if (old && Math.hypot(route.sample(130).x-old.x,route.sample(130).y-old.y)<25) score -= 0.3;
      if (!best || score<best.score) best = {route,score,end};
    }
    line = best?.route ?? null;
    dead = best ? best.end : true;
    along = 0;
  }

  // `manual` means the player is steering or idle, so the car never turns round by itself.
  // `wish` is a map direction or null. `fresh` marks a wish given in the last few seconds.
  // `route` is a parcel route or timed run to follow, `along` the progress on it.
  function step(car,dt,{wish=null, fresh=false, back=false, manual=false, route=null, progress=0, stop=false, cap=Infinity, pace=1.7, others=[], flair=true}) {
    const speed = Math.hypot(car.vx,car.vy);
    const facing = turning ?? car.angle;
    detour = Math.max(0,detour-dt);
    if (manual) turning = null;
    if (back && turning===null) {
      turning = wrap(car.angle+Math.PI);
      detour = 9;
      line = null;
      age = 0;
    }
    // A clear wish wins over the planned route for a while. The route takes over again afterwards.
    if (route) {
      const p = route.sample(progress), way = route.heading(progress+70,30);
      if (fresh && wish!==null && Math.abs(wrap(way-wish))>0.8) detour = Math.max(detour,2.5);
      if (Math.hypot(car.x-p.x,car.y-p.y)>60) detour = Math.max(detour,0.3);
    }
    if (route && !detour) {
      if (joined!==route) { joined = route; line = null; }
      line = route;
      along = progress;
      dead = true;
      age = 0;
      const way = route.heading(progress+22,14);
      if (!manual && turning===null && progress<route.length-40 && Math.cos(way-car.angle)<-0.3) turning = way;
    } else {
      joined = null;
      if (line===route) line = null;
      age -= dt;
      if (!line || age<=0) {
        plan(car,facing,wish,fresh ? 1.3 : 0.4);
        age = 0.1;
      } else along = line.project(car.x,car.y).distance;
      if (!manual && turning===null && dead && (!line || line.length-along<16) && speed<4) turning = wrap(car.angle+Math.PI);
    }

    // Turn round on the spot, so a narrow lane never needs a three-point turn.
    if (turning!==null) {
      if (speed>1.2) return {turn:0,pedal:-Math.sign(car.vx*Math.sin(car.angle)-car.vy*Math.cos(car.angle)) || 0,slide:false,spin:0,limit:0};
      const error = wrap(turning-car.angle);
      if (Math.abs(error)>0.12) return {turn:Math.sign(error),pedal:0,slide:false,spin:Math.sign(error)*Math.min(Math.abs(error),3.4*dt),limit:0};
      turning = null;
      age = 0;
    }
    if (!line) return {turn:0,pedal:0,slide:false,spin:0,limit:0};

    let limit = cap;
    for (let d=10; d<200; d+=14) {
      const bend = Math.abs(wrap(line.heading(along+d+14,12)-line.heading(along+d-14,12)))/28;
      const corner = Math.max(4.5,Math.sqrt(pace/Math.max(bend,1e-4)));
      limit = Math.min(limit,Math.sqrt(corner**2+2*7*Math.max(0,d-20)/6));
    }
    if (stop || !(route && !detour) && dead) limit = Math.min(limit,Math.sqrt(Math.max(0,line.length-along-8)*2*6/6));

    // Share the road: keep right, follow slow drivers and pass them when the other lane is clear.
    const ahead = line.sample(along+14+speed*1.5), way = line.heading(along+14+speed*1.5,14);
    const lane = others.length && ahead.width>twoLane ? Math.min(7.5,ahead.width-9) : 0;
    let slow = null, oncoming = false, beside = false, tight = 0;
    if (lane) for (const other of others) {
      const rx = other.x-car.x, ry = other.y-car.y, gap = Math.hypot(rx,ry);
      if (gap>330) continue;
      const on = line.project(other.x,other.y), d = on.distance-along;
      if (on.gap>19) continue;
      const same = Math.cos(other.angle-line.heading(on.distance,14))>0;
      if (same && d>-34 && d<34) beside = true;
      if (same && d>18 && d<110 && (!slow || d<slow.d)) slow = {d,speed:other.speed/6};
      if (!same && d>-20 && d<300) oncoming = true;
      if (d>-34 && d<(same ? 34 : 120)) tight = 3;  // Give a neighbour a little more room.
    }
    const open = lane>=5 && !oncoming;
    const want = open && (slow && slow.speed<limit-1.5 || beside && passing>0.4) ? 1 : 0;
    passing += clamp(want-passing,-1.6*dt,1.3*dt);
    if (slow && passing<0.6) limit = Math.min(limit,slow.speed+Math.max(-slow.speed,(slow.d-42)/9));
    room += clamp((lane ? tight : 0)-room,-4*dt,9*dt);
    const offset = (lane+room)*(1-2*passing);
    const aimX = ahead.x+Math.cos(way)*offset, aimY = ahead.y+Math.sin(way)*offset;
    const error = wrap(Math.atan2(aimX-car.x,car.y-aimY)-car.angle);
    if (Math.abs(error)>1.2) limit = Math.min(limit,4);

    // Let the tail swing out through a proper bend.
    sliding = Math.max(0,sliding-dt);
    if (flair && !slow && !oncoming && speed>8 && Math.abs(error)>0.3 && Math.abs(error)<1) sliding = 0.18;
    const over = speed-limit;
    return {
      turn:clamp(error*3.2,-1,1), pedal:over<0 ? Math.min(1,-over*0.7+0.12) : over>1.2 ? -Math.min(1,over*0.4) : 0,
      slide:sliding>0, spin:0, limit
    };
  }

  return {step, clear, get line() { return line; }, get along() { return along; }, get turning() { return turning!==null; }};
}
