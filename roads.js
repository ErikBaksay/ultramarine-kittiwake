"use strict";

function createRoads(paths) {
  const drivingRadius = width => Math.max(0, width - 6);
  const segments = [];
  for (const path of paths) {
    const segmentCount = path.length === 1 ? 1 : path.length - 1;
    for (let i = 0; i < segmentCount; i++) {
      const [x, y, width] = path[i];
      const [endX, endY, endWidth] = path[i + 1] ?? path[i];
      const dx = endX - x;
      const dy = endY - y;
      const lengthSquared = dx * dx + dy * dy;
      segments.push({
        x, y, dx, dy,
        inverseLengthSquared: lengthSquared ? 1 / lengthSquared : 0,
        width: lengthSquared ? width : Math.max(width, endWidth),
        widthChange: lengthSquared ? endWidth - width : 0
      });
    }
  }

  function nearest(x, y) {
    let bestX, bestY, bestDistance, bestWidth, bestSegment;
    let bestMargin = Infinity;
    for (const segment of segments) {
      const {x: startX, y: startY, dx, dy, inverseLengthSquared, width, widthChange} = segment;
      const t = Math.max(0, Math.min(1, ((x - startX) * dx + (y - startY) * dy) * inverseLengthSquared));
      const roadX = startX + dx * t;
      const roadY = startY + dy * t;
      const offsetX = x - roadX;
      const offsetY = y - roadY;
      const distance = Math.sqrt(offsetX * offsetX + offsetY * offsetY);
      const roadWidth = width + widthChange * t;
      // Use the road with the most room at an overlap.
      const margin = distance - roadWidth;
      if (margin < bestMargin) {
        bestMargin = margin;
        bestX = roadX;
        bestY = roadY;
        bestDistance = distance;
        bestWidth = roadWidth;
        bestSegment = segment;
      }
    }
    return bestMargin === Infinity ? null : {x: bestX, y: bestY, distance: bestDistance, width: bestWidth, angle: Math.atan2(bestSegment.dx, -bestSegment.dy)};
  }

  function constrain(car) {
    const road = nearest(car.x, car.y);
    if (!road) {
      car.shoulder = false;
      return;
    }
    const limit = drivingRadius(road.width);
    car.shoulder = road.distance > Math.max(0, limit - 7);
    if (road.distance <= limit) return;

    const nx = (car.x - road.x) / road.distance;
    const ny = (car.y - road.y) / road.distance;
    car.x -= nx * (road.distance - limit);
    car.y -= ny * (road.distance - limit);
    // Keep velocity along the bank and absorb outward motion.
    const impact = Math.max(0, car.vx * nx + car.vy * ny);
    car.vx -= nx * impact;
    car.vy -= ny * impact;
  }

  function boundaryPath() {
    const outline = new Path2D();
    for (const {x, y, dx, dy, width, widthChange} of segments) {
      const start = drivingRadius(width);
      const end = drivingRadius(width + widthChange);
      if (!dx && !dy) {
        outline.moveTo(x + start, y);
        outline.arc(x, y, start, 0, 2 * Math.PI, true);
      } else {
        const side = Math.atan2(dy, dx) + Math.PI / 2;
        const nx = Math.cos(side), ny = Math.sin(side);
        outline.moveTo(x + nx * start, y + ny * start);
        outline.lineTo(x + dx + nx * end, y + dy + ny * end);
        outline.arc(x + dx, y + dy, end, side, side - Math.PI, true);
        outline.lineTo(x - nx * start, y - ny * start);
        outline.arc(x, y, start, side - Math.PI, side - 2 * Math.PI, true);
      }
      outline.closePath();
    }
    return outline;
  }

  return {constrain, nearest, boundaryPath};
}
