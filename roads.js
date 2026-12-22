"use strict";

function createRoads(paths, corridors, worldWidth = Infinity, worldHeight = Infinity) {
  const carRadius = 17;
  const minX = Number.isFinite(worldWidth) ? Math.min(carRadius, worldWidth / 2) : -Infinity;
  const minY = Number.isFinite(worldHeight) ? Math.min(carRadius, worldHeight / 2) : -Infinity;
  const maxX = worldWidth - minX;
  const maxY = worldHeight - minY;
  function smoothstep(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }

  // The soft bank starts at the painted edge, so the tarmac itself never drags.
  function vergeWidth(verge, radius) {
    return Math.max(1, Math.min(radius, Math.max(3, Math.min(9, verge))));
  }

  const lines = [];
  for (const path of paths) {
    for (let i = 0; i < Math.max(1, path.length - 1); i++) {
      const [x, y, width] = path[i];
      const [endX, endY, endWidth] = path[i + 1] ?? path[i];
      const dx = endX - x;
      const dy = endY - y;
      const length = Math.hypot(dx, dy);
      lines.push({
        x, y, dx, dy, length,
        ux: length ? dx / length : 0,
        uy: length ? dy / length : 0,
        width, widthChange: endWidth - width
      });
    }
  }

  const segments = [];
  for (const corridor of corridors) {
    for (let i = 0; i < Math.max(1, corridor.length - 1); i++) {
      const [x, y, start, left, right, bare = 0] = corridor[i];
      const [endX, endY, end, endLeft, endRight, endBare = 0] = corridor[i + 1] ?? corridor[i];
      const dx = endX - x;
      const dy = endY - y;
      const length = Math.hypot(dx, dy);
      const radiusChange = end - start;
      const slope = length ? radiusChange / length : Math.sign(radiusChange);
      segments.push({
        x, y, dx, dy, length,
        ux: length ? dx / length : 0,
        uy: length ? dy / length : 0,
        start, end, slope, radiusChange,
        taper: Math.abs(slope) < 1 ? slope / Math.sqrt(1 - slope * slope) : 0,
        left, leftChange: endLeft - left,
        right, rightChange: endRight - right,
        bare, bareChange: endBare - bare
      });
    }
  }

  function nearest(x, y) {
    let best;
    let bestMargin = Infinity;
    for (const segment of lines) {
      const {x: startX, y: startY, dx, dy, length, ux, uy, width, widthChange} = segment;
      const along = (x - startX) * ux + (y - startY) * uy;
      const t = length ? Math.max(0, Math.min(1, along / length)) : Number(widthChange > 0);
      const roadX = startX + dx * t;
      const roadY = startY + dy * t;
      const distance = Math.sqrt((x - roadX) ** 2 + (y - roadY) ** 2);
      const roadWidth = width + widthChange * t;
      const margin = distance - roadWidth;
      if (margin < bestMargin) {
        bestMargin = margin;
        best = {x: roadX, y: roadY, distance, width: roadWidth, angle: length ? Math.atan2(dx, -dy) : 0};
      }
    }
    return best ?? null;
  }

  function constrain(car, dt = 1 / 60) {
    const x = Math.max(minX, Math.min(maxX, car.x));
    const y = Math.max(minY, Math.min(maxY, car.y));
    if ((car.x - x) * car.vx > 0) car.vx = 0;
    if ((car.y - y) * car.vy > 0) car.vy = 0;
    car.x = x;
    car.y = y;

    let bestMargin = Infinity;
    let bestVerge = 1, bestBare = 0, normalX = 0, normalY = 0;
    let snow = segments.length ? 1 : 0;
    for (const segment of segments) {
      const {x, y, dx, dy, length, ux, uy, start, slope, radiusChange, taper, left, leftChange, right, rightChange, bare, bareChange} = segment;
      const rx = car.x - x;
      const ry = car.y - y;
      let t = Number(radiusChange > 0);
      if (length && Math.abs(slope) < 1) {
        const along = rx * ux + ry * uy;
        const across = Math.abs(rx * uy - ry * ux);
        // The closest spot on a widening corridor lies towards its wider end.
        t = Math.max(0, Math.min(1, (along + across * taper) / length));
      }
      const offsetX = rx - dx * t;
      const offsetY = ry - dy * t;
      const distance = Math.sqrt(offsetX * offsetX + offsetY * offsetY);
      const radius = start + radiusChange * t;
      const margin = distance - radius;
      const bareFraction = bare + bareChange * t;
      // Each side of the road has its own verge.
      const verge = vergeWidth(dx * ry - dy * rx > 0 ? right + rightChange * t : left + leftChange * t, radius);
      if (margin < bestMargin) {
        bestMargin = margin;
        bestVerge = verge;
        bestBare = bareFraction;
        normalX = distance ? offsetX / distance : 0;
        normalY = distance ? offsetY / distance : 0;
      }
      if (snow > 0 && margin < 8) {
        const bareBlend = bareFraction * smoothstep(1 - margin / 8);
        snow = Math.min(snow, smoothstep(1 + margin / verge) * (1 - bareBlend));
      }
    }

    car.snow = bestMargin > 0 ? Math.min(snow, 1 - bestBare) : snow;
    car.shoulder = car.snow > 0.1;
    car.bank = segments.length
      ? smoothstep(1 + bestMargin / bestVerge)
      : 0;
    if (!car.bank) return;

    if (bestMargin > 0) {
      car.x -= normalX * bestMargin;
      car.y -= normalY * bestMargin;
    }
    const outwardSpeed = car.vx * normalX + car.vy * normalY;
    if (outwardSpeed > 0) {
      const absorbed = bestMargin > 0 ? 1 : 1 - Math.exp(-12 * dt * car.bank);
      car.vx -= normalX * outwardSpeed * absorbed;
      car.vy -= normalY * outwardSpeed * absorbed;
    }
  }

  function boundaryPath() {
    const outline = new Path2D();
    for (const {x, y, dx, dy, length, start, end, slope} of segments) {
      if (!length || Math.abs(slope) >= 1) {
        const useEnd = end > start;
        const cx = useEnd ? x + dx : x;
        const cy = useEnd ? y + dy : y;
        const radius = Math.max(start, end);
        outline.moveTo(cx + radius, cy);
        outline.arc(cx, cy, radius, 0, 2 * Math.PI, true);
      } else {
        const angle = Math.atan2(dy, dx);
        const side = Math.acos(-slope);
        const left = angle + side;
        const right = angle - side;
        outline.moveTo(x + Math.cos(left) * start, y + Math.sin(left) * start);
        outline.lineTo(x + dx + Math.cos(left) * end, y + dy + Math.sin(left) * end);
        outline.arc(x + dx, y + dy, end, left, right, true);
        outline.lineTo(x + Math.cos(right) * start, y + Math.sin(right) * start);
        outline.arc(x, y, start, right, left - 2 * Math.PI, true);
      }
      outline.closePath();
    }
    return outline;
  }

  return {constrain, nearest, boundaryPath};
}
