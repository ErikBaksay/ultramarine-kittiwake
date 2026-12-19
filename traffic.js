"use strict";

function createTraffic(paths) {
  const vehicles = [];
  let player;
  let spriteSource;
  let sprite;

  function sample(vehicle, distance) {
    const {length, segments} = vehicle;
    const wrapped = (distance % length + length) % length;
    let first = 0;
    let last = segments.length - 1;
    while (first < last) {
      const middle = Math.ceil((first + last) / 2);
      if (segments[middle].start <= wrapped) first = middle;
      else last = middle - 1;
    }
    const {x, y, dx, dy, start, span, width, widthChange} = segments[first];
    const t = (wrapped - start) / span;
    return {x: x + dx * t, y: y + dy * t, dx, dy, width: width + widthChange * t};
  }

  function locate(vehicle) {
    const middle = sample(vehicle, vehicle.distance);
    const behind = sample(vehicle, vehicle.distance - 18);
    const ahead = sample(vehicle, vehicle.distance + 18);
    const dx = ahead.x - behind.x;
    const dy = ahead.y - behind.y;
    vehicle.angle = dx || dy ? Math.atan2(dx, -dy) : Math.atan2(middle.dx, -middle.dy);
    vehicle.forwardX = Math.sin(vehicle.angle);
    vehicle.forwardY = -Math.cos(vehicle.angle);
    const laneOffset = Math.min(11, Math.max(0, middle.width - 10));
    vehicle.x = middle.x - vehicle.forwardY * laneOffset;
    vehicle.y = middle.y + vehicle.forwardX * laneOffset;
  }

  for (const path of paths) {
    if (path.length < 3) continue;
    const [startX, startY] = path[0];
    const [endX, endY] = path[path.length - 1];
    if (startX !== endX || startY !== endY) continue;

    const segments = [];
    let length = 0;
    for (let i = 1; i < path.length; i++) {
      const [x, y, width] = path[i - 1];
      const [nextX, nextY, nextWidth] = path[i];
      const dx = nextX - x;
      const dy = nextY - y;
      const span = Math.hypot(dx, dy);
      if (!span) continue;
      segments.push({x, y, dx, dy, width, widthChange: nextWidth - width, start: length, span});
      length += span;
    }
    if (!length) continue;

    const index = vehicles.length;
    const cruise = 54 + index * 7 % 19;
    const distance = length * (0.25 + 0.13 * (index % 4));
    const vehicle = {segments, length, cruise, speed: cruise, distance};
    locate(vehicle);
    vehicles.push(vehicle);
  }

  function step(dt) {
    for (const vehicle of vehicles) {
      let target = vehicle.cruise;
      if (player) {
        const dx = player.x - vehicle.x;
        const dy = player.y - vehicle.y;
        const ahead = dx * vehicle.forwardX + dy * vehicle.forwardY;
        const across = dy * vehicle.forwardX - dx * vehicle.forwardY;
        if (ahead > 0 && ahead < 90 && Math.abs(across) < 14) {
          target *= 0.45 + 0.55 * (ahead / 90);
        }
      }
      vehicle.speed += (target - vehicle.speed) * Math.min(1, dt * 3);
      vehicle.distance = (vehicle.distance + vehicle.speed * dt) % vehicle.length;
      locate(vehicle);
    }
  }

  function draw(ctx, coupe, car) {
    player = car;
    if (!vehicles.length || !coupe.naturalWidth || !coupe.naturalHeight) return;
    if (spriteSource !== coupe) {
      spriteSource = coupe;
      sprite = document.createElement("canvas");
      sprite.width = coupe.naturalWidth;
      sprite.height = coupe.naturalHeight;
      const tint = sprite.getContext("2d");
      tint.drawImage(coupe, 0, 0);
      tint.globalCompositeOperation = "source-atop";
      tint.fillStyle = "rgba(110, 142, 153, 0.65)";
      tint.fillRect(0, 0, sprite.width, sprite.height);
    }
    for (const vehicle of vehicles) {
      ctx.save();
      ctx.translate(vehicle.x, vehicle.y);
      ctx.rotate(vehicle.angle);
      ctx.drawImage(sprite, -9, -13.5, 18, 27);
      ctx.restore();
    }
  }

  return {step, draw};
}
