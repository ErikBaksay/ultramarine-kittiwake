"use strict";

// Follow the two connected South Shore roads from the western cove to town.
function createSprint(paths) {
  const route = paths[1].slice(0,-3).reverse().concat(paths[0].slice(1,-1));
  const [x,y] = route[0];
  const start = {x,y,angle:Math.atan2(route[1][0]-x,y-route[1][1])};
  const line = new Path2D();
  const gates = [];
  let distance = 0;
  line.moveTo(x,y);
  for (let i=1; i<route.length; i++) {
    const [x,y,width] = route[i];
    const dx = x-route[i-1][0], dy = y-route[i-1][1];
    distance += Math.hypot(dx,dy);
    line.lineTo(x,y);
    if ((distance>260 && i<route.length-4) || i===route.length-1) {
      gates.push({x,y,width,angle:Math.atan2(dy,dx)});
      distance = 0;
    }
  }

  const panel = document.querySelector("#sprint-status");
  const timer = panel.querySelector("strong");
  const detail = panel.querySelector("span");
  const button = document.querySelector("#sprint");
  const saveKey = "nordvik.coast.v1";
  let best = null, splits, ticks, active = false;
  let ghost = [], recording;
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey));
    if (saved?.splits?.length===gates.length && saved.splits.every(Number.isFinite)) {
      best = saved.splits;
      if (Array.isArray(saved.ghost) && saved.ghost.every(Number.isFinite)) ghost = saved.ghost;
    }
  } catch {} // Local storage can be disabled for file URLs.
  const format = ticks => Math.floor(ticks/3600)+":"+(ticks%3600/60).toFixed(2).padStart(5,"0");

  function set(enabled) {
    active = enabled;
    panel.hidden = !enabled;
    button.textContent = enabled ? "End sprint" : "Coast sprint";
    ticks = 0;
    splits = [];
    recording = [x,y,start.angle];
    timer.textContent = format(0);
    detail.textContent = (best ? "Best "+format(best.at(-1)) : "Coast sprint")+" · Gas to go";
  }

  function step(car,pedal) {
    if (!active || splits.length===gates.length || (!ticks && !pedal)) return;
    timer.textContent = format(++ticks);
    // Sample at 10 Hz for up to two minutes. Longer runs still save splits.
    if (ticks%6===0 && ticks<=7200) recording.push(car.x,car.y,car.angle);
    const gate = gates[splits.length];
    if (ticks===1) detail.textContent = "Gate 1 / "+gates.length;
    if (Math.hypot(car.x-gate.x,car.y-gate.y)>gate.width+10) return;
    const delta = best ? (ticks-best[splits.length])/60 : 0;
    splits.push(ticks);
    if (splits.length===gates.length) {
      if (!best || delta<0) {
        best = splits;
        ghost = ticks<=7200 ? recording : [];
        try { localStorage.setItem(saveKey,JSON.stringify({splits:best,ghost})); } catch {}
        detail.textContent = "New best · Reset to retry";
      } else {
        detail.textContent = "Best "+format(best.at(-1))+" · Reset";
      }
    } else {
      const difference = best ? "  "+(delta>0 ? "+" : "")+delta.toFixed(2)+"s" : "";
      detail.textContent = "Gate "+(splits.length+1)+" / "+gates.length+difference;
    }
  }

  function draw(ctx, car, coupe) {
    if (!active || splits.length===gates.length) return;
    ctx.save();
    ctx.strokeStyle = "#12375085";
    ctx.lineWidth = 3.4;
    ctx.stroke(line);
    ctx.strokeStyle = "#92fff3";
    ctx.setLineDash([8,6]);
    ctx.lineWidth = 1.8;
    ctx.stroke(line);
    ctx.setLineDash([]);
    const gate = gates[splits.length];
    ctx.translate(gate.x,gate.y);
    ctx.rotate(gate.angle);
    const end = splits.length===gates.length-1;
    const width = gate.width;
    ctx.fillStyle = "#10324a9c";
    ctx.fillRect(-4,-width,8,2*width);
    ctx.fillStyle = end ? "#fff" : "#7affeb";
    for (let i=0; i<12; i++) {
      ctx.fillRect(end && i%2 ? 0 : -4, -width+i*width/6, end ? 4 : 8, end ? width/6 : width/12);
    }
    for (const sign of [-1,1]) {
      ctx.fillStyle = "#112739";
      ctx.fillRect(-5,sign*width-3,10,6);
      ctx.fillStyle = "#ff913f";
      ctx.fillRect(-4,sign*width-2,8,4);
    }
    ctx.restore();

    const frame = Math.floor(ticks/6)*3;
    if (ticks && frame+5<ghost.length) {
      const sample = i => ghost[i]+(ghost[i+3]-ghost[i])*(ticks%6)/6;
      ctx.save();
      ctx.translate(sample(frame),sample(frame+1));
      ctx.rotate(sample(frame+2));
      ctx.globalAlpha = 0.38;
      ctx.drawImage(coupe,-9,-13.5,18,27);
      ctx.restore();
    }

    // A heading pointer stays near the car even if the driver misses a turn.
    ctx.save();
    ctx.translate(car.x,car.y);
    ctx.rotate(Math.atan2(gate.y-car.y,gate.x-car.x));
    ctx.beginPath();
    ctx.moveTo(20,-5);
    ctx.lineTo(26,0);
    ctx.lineTo(20,5);
    ctx.strokeStyle = "#113048";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = "#8fffea";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  return {start, set, step, draw, get active() { return active; }};
}
