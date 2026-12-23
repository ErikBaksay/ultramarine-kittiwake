"use strict";

// Every car shares the same easy handling. These factors only shade it, with the coupe as 1.
// `swing` is how far the tail comes out in a slide, `care` the share of a knock that reaches the parcel,
// `cruise` the relaxed touch speed in m/s. Length, height and roof centre are in artwork units, 18 to a car width.
// `carSize` turns those into world units, so a five metre car sits believably beside a nine metre cabin.
const carSize = 0.6;
const cars = [
  {id:"coupe", name:"Classic coupe", price:0, note:"Light and lively", length:27, tall:27, roof:0,
    power:1, drag:1, grip:1, swing:1, care:1, cruise:19},
  {id:"fjord", name:"Fjord estate", price:300, note:"Calm, sure-footed, kind to parcels", length:31, tall:33, roof:1.5,
    power:1.05, drag:0.98, grip:1.2, swing:0.9, care:0.5, cruise:19},
  {id:"volt", name:"Volt fastback", price:600, note:"Instant pull, playful tail", length:29, tall:33, roof:0.4,
    power:1.4, drag:0.95, grip:1.05, swing:1.08, care:1, cruise:20, electric:true},
  {id:"aura", name:"Aura saloon", price:800, note:"Smooth, with the highest top speed", length:30, tall:33, roof:0,
    power:1.2, drag:0.8, grip:1.1, swing:1, care:0.8, cruise:21, electric:true}
];

function drive(car, turn, pedal, slide, dt) {
  const feel = car.model ?? cars[0];
  car.steer += (turn - car.steer) * (1 - Math.exp(-19 * dt));

  const sin = Math.sin(car.angle);
  const cos = Math.cos(car.angle);
  const forward = car.vx * sin - car.vy * cos;
  const lateral = car.vx * cos + car.vy * sin;
  const speed = Math.hypot(forward, lateral);
  const direction = speed ? (forward < 0 ? -1 : 1) : Math.sign(pedal) || 1;
  const slip = speed ? Math.atan2(-lateral * direction, Math.abs(forward)) : 0;
  const snow = car.snow ?? (car.shoulder ? 1 : 0);
  const assist = slide && direction > 0 ? Math.max(0, Math.min(1, (speed - 6) / 6)) : 0;

  const braking = pedal * direction < 0;
  const power = direction > 0
    ? 11 * feel.power * (1 - Math.min(0.85, speed / 58))
    : 5.5 * (1 - Math.min(1, speed / 9));
  const acceleration = braking ? -(18 - 6 * snow) : power * (1 - 0.18 * snow);
  const rollingResistance = 0.45 + 1.3 * snow;
  const drag = (0.055 + 0.0037 * speed) * feel.drag + 0.27 * snow;
  const scrub = Math.abs(slip) * (0.11 + 0.13 * assist) + 0.055 * assist;
  const speedChange = Math.abs(pedal) * acceleration - rollingResistance - speed * (drag + scrub);
  const nextSpeed = Math.max(0, speed + speedChange * dt);

  if (!nextSpeed) {
    car.vx = car.vy = car.yawRate = 0;
    car.assisted = car.sliding = false;
    return;
  }

  // Steering turns the chassis first. Tire grip then pulls the velocity toward it.
  const steer = car.steer * (0.68 + 0.32 * Math.abs(car.steer));
  const steeringGain = 2.95 * nextSpeed / ((nextSpeed + 2.6) * (1 + nextSpeed / 35));
  const recovery = car.assisted && !assist ? Math.min(1, Math.abs(slip) / 0.5) : 0;
  const stability = 2.3 - 1.75 * assist + 9 * recovery;
  const targetYaw = direction * steer * steeringGain * (1 + 0.25 * assist - 0.08 * snow) - slip * stability;
  const yawRate = car.yawRate ?? 0;
  car.yawRate = yawRate + (targetYaw - yawRate) * (1 - Math.exp(-(20 - 7 * assist) * dt));

  const steeredSlip = slip + car.yawRate * dt;
  const grip = (15 - 5 * snow) * feel.grip * (1 - 0.76 * feel.swing * assist - 0.72 * recovery) / (1 + 0.017 * nextSpeed);
  const nextSlip = steeredSlip * Math.exp(-grip * dt);
  car.angle += car.yawRate * dt;
  const travel = car.angle - nextSlip;
  car.assisted = assist > 0 || (car.assisted && Math.abs(nextSlip) > 0.05);
  car.sliding = car.assisted && Math.abs(nextSlip) > 0.20;
  car.vx = Math.sin(travel) * nextSpeed * direction;
  car.vy = -Math.cos(travel) * nextSpeed * direction;
  car.x += car.vx * 6 * dt;
  car.y += car.vy * 6 * dt;
}

// One-thumb driving. The car turns towards `wish`, a direction on the map, or keeps straight on when it is null.
// It eases off for a sharp turn and swings round on the spot when pulled backwards, so there is no reverse to learn.
function follow(car, wish, cap, dt) {
  const speed = Math.hypot(car.vx,car.vy), forward = car.vx*Math.sin(car.angle)-car.vy*Math.cos(car.angle);
  const error = wish===null ? 0 : Math.atan2(Math.sin(wish-car.angle),Math.cos(wish-car.angle)), size = Math.abs(error);
  if (speed<2.5 && size>0.5) return {turn:Math.sign(error), pedal:0, slide:false, spin:Math.sign(error)*Math.min(size,3.6*dt)};
  const limit = size>1.9 ? 0 : cap*(1-0.45*Math.min(1,Math.max(0,size-0.5)/1.2)), over = speed-limit;
  return {
    turn:Math.max(-1,Math.min(1,error*5)), spin:0,
    pedal:forward<-0.5 ? 1 : over<0 ? Math.min(1,0.12-over*0.7) : over>1.2 ? -Math.min(1,over*0.3) : 0,
    slide:speed>10 && size>0.8 && size<1.5
  };
}
