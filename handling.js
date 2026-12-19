"use strict";

function drive(car, turn, pedal, slide, dt) {
  car.steer += (turn - car.steer) * (1 - Math.exp(-15 * dt));

  const sin = Math.sin(car.angle);
  const cos = Math.cos(car.angle);
  const forward = car.vx * sin - car.vy * cos;
  const lateral = car.vx * cos + car.vy * sin;
  const direction = forward < 0 ? -1 : 1;
  let speed = direction * Math.hypot(forward, lateral);
  let slip = speed ? Math.atan2(-lateral * direction, Math.abs(forward)) : 0;

  const braking = speed * pedal < 0;
  const acceleration = braking ? 18 : pedal > 0 ? 8.5 : 5;
  const drag = 0.085 + 0.0046 * Math.abs(speed) + (car.shoulder ? 1.4 : 0);
  speed += (pedal * acceleration - speed * drag) * dt;
  if (!pedal) speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - dt);
  speed = Math.max(-7.5, speed);
  if (speed * direction <= 0) slip = 0;

  const driftStart = 25 / 3.6;
  const drifting = slide && speed > driftStart && Math.abs(car.steer) > 0.05;
  const driftBlend = Math.min(1, Math.max(0, (speed - driftStart) / 5));
  const targetSlip = drifting ? car.steer * (0.3 + 0.34 * driftBlend) : 0;
  const recovery = car.assisted ? 5 : 10;
  const slipRate = drifting ? 6 : recovery;
  const nextSlip = slip + (targetSlip - slip) * (1 - Math.exp(-slipRate * dt));
  car.assisted = drifting || (car.assisted && speed > 1 && Math.abs(nextSlip) > 0.04);
  car.sliding = car.assisted && Math.abs(nextSlip) > 0.22;

  // Steer the velocity first, then turn the chassis further into the bend.
  const speedFactor = Math.max(-1, Math.min(1, speed / 8));
  const turnRate = 1.7 - 0.4 * Math.min(1, Math.abs(nextSlip) / 0.64);
  const travel = car.angle - slip + car.steer * speedFactor * turnRate * dt;
  car.angle = travel + nextSlip;
  car.vx = Math.sin(travel) * speed;
  car.vy = -Math.cos(travel) * speed;
  car.x += car.vx * 6 * dt;
  car.y += car.vy * 6 * dt;
}
