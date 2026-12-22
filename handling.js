"use strict";

function drive(car, turn, pedal, slide, dt) {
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
    ? 11 * (1 - Math.min(0.85, speed / 58))
    : 5.5 * (1 - Math.min(1, speed / 9));
  const acceleration = braking ? -(18 - 6 * snow) : power * (1 - 0.18 * snow);
  const rollingResistance = 0.45 + 1.3 * snow;
  const drag = 0.055 + 0.0037 * speed + 0.27 * snow;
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
  const grip = (15 - 5 * snow) * (1 - 0.76 * assist - 0.72 * recovery) / (1 + 0.017 * nextSpeed);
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
