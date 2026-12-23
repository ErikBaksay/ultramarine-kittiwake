"use strict";

// A small pool of drivers follows real routes and stays in the player's part of the region.
function createTraffic(navigator, stops) {
  const count = 11, reach = 1500, twoLane = 14.9;
  const vehicles = [];
  let looks = [];
  const bodies = ["coupe","fjord","coupe","aura","fjord","volt"].map(id => cars.find(car => car.id===id));

  function place(vehicle, player, anywhere) {
    vehicle.route = null;
    for (let attempt=0; attempt<4; attempt++) {
      const a = stops[Math.floor(Math.random()*stops.length)];
      const b = stops[Math.floor(Math.random()*stops.length)];
      if (a === b) continue;
      const route = navigator.route(a.x,a.y,b.node);
      if (!route || route.length<700) continue;
      // Pick a stretch that passes near the player but out of view.
      const options = [];
      for (let d=60; d<route.length-240; d+=80) {
        const p = route.sample(d), gap = Math.hypot(p.x-player.x,p.y-player.y);
        if (gap<reach*0.9 && gap>(anywhere ? 180 : 620) && p.width>twoLane
          && !vehicles.some(v => v.route && v!==vehicle && Math.hypot(v.x-p.x,v.y-p.y)<90)) options.push(d);
      }
      if (!options.length) continue;
      const van = Math.random()<0.27, body = Math.floor(Math.random()*bodies.length), distance = options[Math.floor(Math.random()*options.length)];
      // Leave the road before it narrows to a single lane.
      let end = distance;
      while (end<route.length && route.sample(end).width>twoLane) end += 20;
      if (end-distance<260) continue;
      Object.assign(vehicle, {
        route, distance, end:Math.min(end,route.length), van, jam:0, yielding:0,
        cruise:62+Math.random()*30, speed:55, aside:0, alpha:0, stun:0, shoveX:0, shoveY:0, spin:0, passed:false, honked:0,
        look:Math.floor(Math.random()*32), body, length:(van ? 38 : bodies[body].length)*carSize
      });
      locate(vehicle);
      Object.assign(vehicle,{lastX:vehicle.x,lastY:vehicle.y,drawX:vehicle.x,drawY:vehicle.y});
      return;
    }
  }

  function locate(vehicle) {
    const p = vehicle.route.sample(vehicle.distance);
    vehicle.lastX = vehicle.x;
    vehicle.lastY = vehicle.y;
    vehicle.angle = vehicle.route.heading(vehicle.distance,18);
    vehicle.forwardX = Math.sin(vehicle.angle);
    vehicle.forwardY = -Math.cos(vehicle.angle);
    const lane = Math.min(7.5,Math.max(0,p.width-9))+vehicle.aside;
    vehicle.x = p.x-vehicle.forwardY*lane+vehicle.shoveX;
    vehicle.y = p.y+vehicle.forwardX*lane+vehicle.shoveY;
  }

  for (let i=0; i<count; i++) vehicles.push({route:null,wait:0,fresh:true});

  // Returns what happened this step so scoring and sound can react.
  function step(dt, car, enabled) {
    const events = {hit:0, near:0, horn:false};
    let placed = false;
    for (const vehicle of vehicles) {
      if (!enabled) { Object.assign(vehicle,{route:null,wait:0,fresh:true}); continue; }
      if (!vehicle.route) {
        vehicle.wait -= dt;
        if (vehicle.wait>0 || placed) continue;
        placed = true;  // Route at most one new driver in a step.
        place(vehicle,car,vehicle.fresh);  // The first drivers may already be close by.
        vehicle.fresh = false;
        vehicle.wait = 0.5+Math.random();
        continue;
      }
      const dx = car.x-vehicle.x, dy = car.y-vehicle.y, gap = Math.hypot(dx,dy);
      const left = vehicle.end-vehicle.distance;
      // Drivers tuck in towards their own verge as the player comes past.
      vehicle.aside += ((gap<150 ? 4 : 0)-vehicle.aside)*Math.min(1,dt*3);
      const fading = left<70;
      vehicle.yielding = Math.max(0,vehicle.yielding-dt);
      const shown = vehicle.yielding ? 0.4 : 1;
      vehicle.alpha = fading ? Math.max(0,vehicle.alpha-dt*1.6) : vehicle.alpha+Math.max(-dt*1.6,Math.min(dt*1.6,shown-vehicle.alpha));
      if ((fading && !vehicle.alpha) || gap>reach) { vehicle.route = null; continue; }

      const bend = Math.abs(Math.atan2(
        Math.sin(vehicle.route.heading(vehicle.distance+48)-vehicle.angle),
        Math.cos(vehicle.route.heading(vehicle.distance+48)-vehicle.angle)));
      let target = vehicle.cruise*(1-Math.min(0.5,bend*0.55));
      const follow = (x,y,room) => {
        const rx = x-vehicle.x, ry = y-vehicle.y;
        const ahead = rx*vehicle.forwardX+ry*vehicle.forwardY;
        const across = Math.abs(ry*vehicle.forwardX-rx*vehicle.forwardY);
        if (ahead>0 && ahead<room && across<9) target = Math.min(target,vehicle.cruise*Math.max(0,(ahead-27)/(room-27)));
        return ahead>0 && ahead<60 && across<9;
      };
      const blocked = !vehicle.yielding && follow(car.x,car.y,110);
      // After a short stand-off, fade and squeeze past instead of blocking the road.
      vehicle.jam = gap<48 && vehicle.speed<16 && Math.hypot(car.vx,car.vy)<4 ? vehicle.jam+dt : Math.max(0,vehicle.jam-dt*2);
      if (vehicle.jam>1.8) { vehicle.yielding = 3.5; vehicle.jam = 0; }
      for (const other of vehicles) {
        if (other!==vehicle && other.route && other.forwardX*vehicle.forwardX+other.forwardY*vehicle.forwardY>-0.3) follow(other.x,other.y,90);
      }
      vehicle.honked -= dt;
      if (blocked && vehicle.speed<14 && vehicle.honked<=0) {
        vehicle.honked = 6+Math.random()*5;
        events.horn = true;
      }
      vehicle.stun = Math.max(0,vehicle.stun-dt);
      if (vehicle.stun) target = 0;
      vehicle.braking = target<vehicle.speed-6;
      vehicle.speed += (target-vehicle.speed)*Math.min(1,dt*(vehicle.braking ? 3.4 : 1.1));
      vehicle.distance += vehicle.speed*dt;
      const settle = Math.exp(-dt*(vehicle.stun ? 0.4 : 1.7));
      vehicle.shoveX *= settle;
      vehicle.shoveY *= settle;
      vehicle.spin *= settle;
      locate(vehicle);

      if (vehicle.yielding || vehicle.alpha<0.6 || gap>60) { if (gap>60) vehicle.passed = false; continue; }
      // Two circles along each body are enough at this scale.
      const reachB = vehicle.length*0.26, sin = Math.sin(car.angle), cos = Math.cos(car.angle);
      let deepest = 0, nx = 0, ny = 0;
      const reachA = (car.model?.length ?? 27)*carSize*0.24;
      for (const a of [-reachA,reachA]) for (const b of [-reachB,reachB]) {
        const px = car.x+sin*a-vehicle.x-vehicle.forwardX*b, py = car.y-cos*a-vehicle.y-vehicle.forwardY*b;
        const d = Math.hypot(px,py) || 1, depth = 9.2-d;
        if (depth>deepest) { deepest = depth; nx = px/d; ny = py/d; }
      }
      if (deepest) {
        const closing = -((car.vx-vehicle.forwardX*vehicle.speed/6)*nx+(car.vy-vehicle.forwardY*vehicle.speed/6)*ny);
        car.x += nx*deepest;
        car.y += ny*deepest;
        vehicle.passed = true;
        if (closing>0) {
          car.vx += nx*closing*0.95;
          car.vy += ny*closing*0.95;
          car.yawRate += (nx*cos+ny*sin)*Math.min(2.4,closing*0.13);
          vehicle.shoveX = Math.max(-13,Math.min(13,vehicle.shoveX-nx*closing*0.55));
          vehicle.shoveY = Math.max(-13,Math.min(13,vehicle.shoveY-ny*closing*0.55));
          vehicle.spin = Math.max(-0.5,Math.min(0.5,vehicle.spin+(Math.random()-0.5)*closing*0.06));
          if (closing>3) vehicle.stun = 1.6;
          events.hit = Math.max(events.hit,closing);
        }
      } else if (!vehicle.passed && gap<20 && Math.hypot(car.vx,car.vy)>15) {
        vehicle.passed = true;
        events.near++;
      }
    }
    return events;
  }

  function setLooks(painter) {
    const colors = ["#93a7b8","#e9e4d6","#6b1f2a","#2f5d7c","#3f4a56","#b98b2f","#48705a","#c9d6e2"];
    looks = {cars:colors.map(color => bodies.map(body => painter.paint(body,color))), vans:["#c92f28","#f0ead9","#2b5f86"].map(painter.van)};
  }

  // Glide between physics steps on displays that refresh faster than 60 Hz.
  function settle(blend) {
    for (const vehicle of vehicles) {
      if (!vehicle.route) continue;
      vehicle.drawX = vehicle.lastX+(vehicle.x-vehicle.lastX)*blend;
      vehicle.drawY = vehicle.lastY+(vehicle.y-vehicle.lastY)*blend;
    }
  }

  function draw(ctx) {
    if (!looks.cars) return;
    for (const vehicle of vehicles) {
      if (!vehicle.route) continue;
      ctx.save();
      ctx.translate(vehicle.drawX,vehicle.drawY);
      ctx.rotate(vehicle.angle+vehicle.spin);
      ctx.scale(carSize,carSize);
      ctx.globalAlpha = vehicle.alpha*0.42;
      ctx.fillStyle = "#141a33";
      ctx.beginPath();
      ctx.roundRect(-7.4,-vehicle.length/carSize/2+1.5,16.5,vehicle.length/carSize,4);
      ctx.fill();
      ctx.globalAlpha = vehicle.alpha;
      if (vehicle.van) ctx.drawImage(looks.vans[vehicle.look%looks.vans.length],-9.8,-19,19.6,38);
      else {
        const {tall} = bodies[vehicle.body];
        ctx.drawImage(looks.cars[vehicle.look%looks.cars.length][vehicle.body],-9,-tall/2,18,tall);
      }
      ctx.restore();
    }
  }

  return {step, settle, draw, setLooks, get active() { return vehicles.filter(v => v.route); }};
}
