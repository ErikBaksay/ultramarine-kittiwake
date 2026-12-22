"use strict";

// Timed drives along authored stretches of road, with splits, medals and a best-run ghost.
function createTrials(paths) {
  const upTo = (path,x,y) => {
    const end = path.findIndex(p => Math.hypot(p[0]/3.6-x,p[1]/3.6-y)<1);
    return path.slice(0,end+1);
  };
  const reversed = path => path.slice().reverse();
  const events = [
    {id:"coast", key:"nordvik.coast.v1", name:"Coast sprint", place:"South Shore to town", medals:[32.5,37,46],
      route:paths[1].slice(0,-3).reverse().concat(paths[0].slice(1,-1))},
    {id:"bridge", name:"Fjord crossing", place:"Vestvik to the suspension bridge", medals:[26,29,35.5],
      route:reversed(paths[13]).slice(1).concat(paths[12].slice(1))},
    {id:"harbour", name:"Harbour loop", place:"Once around the old town", medals:[24,26,31],
      route:paths[21].slice()},
    {id:"forest", name:"Forest stage", place:"Upper woods to the north shore", medals:[41.5,47,58],
      route:upTo(paths[17],462,144).concat(paths[18].slice(1),reversed(paths[8].slice(0,paths[8].findIndex(p => Math.hypot(p[0]/3.6-573.4,p[1]/3.6-266.5)<1))).slice(0,-1))},
    {id:"summit", name:"Summit climb", place:"Town bypass to the lodge", medals:[37,40.5,48],
      route:paths[44].slice(0,-1)}
  ];

  for (const event of events) {
    const route = event.route, [x,y] = route[0];
    event.key ??= `nordvik.${event.id}.v1`;
    event.start = {x,y,angle:Math.atan2(route[1][0]-x,y-route[1][1])};
    event.gates = [];
    event.line = createRoute(route);
    let distance = 0;
    for (let i=1; i<route.length; i++) {
      const [x,y,width] = route[i];
      const dx = x-route[i-1][0], dy = y-route[i-1][1];
      distance += Math.hypot(dx,dy);
      if ((distance>260 && i<route.length-4) || i===route.length-1) {
        event.gates.push({x,y,width,angle:Math.atan2(dy,dx)});
        distance = 0;
      }
    }
    event.best = null;
    event.ghost = [];
    try {
      const saved = JSON.parse(localStorage.getItem(event.key));
      if (saved?.splits?.length===event.gates.length && saved.splits.every(Number.isFinite)) {
        event.best = saved.splits;
        if (Array.isArray(saved.ghost) && saved.ghost.every(Number.isFinite)) event.ghost = saved.ghost;
      }
    } catch {} // Local storage can be disabled for file URLs.
  }

  const format = ticks => Math.floor(ticks/3600)+":"+(ticks%3600/60).toFixed(2).padStart(5,"0");
  const medal = (event,ticks) => {
    const place = event.medals.findIndex(seconds => ticks<=seconds*60);
    return place<0 ? null : ["gold","silver","bronze"][place];
  };
  let event = null, splits = [], ticks = 0, recording = [];

  function begin(id) {
    event = events.find(item => item.id===id) ?? null;
    if (!event) return null;
    ticks = 0;
    splits = [];
    recording = [event.start.x,event.start.y,event.start.angle];
    return event.start;
  }

  // Reports a passed gate or the finish. The clock starts with the first pedal input.
  function step(car,pedal) {
    if (!event || splits.length===event.gates.length || (!ticks && !pedal)) return null;
    ticks++;
    // Sample at 10 Hz for up to two minutes. Longer runs still save splits.
    if (ticks%6===0 && ticks<=7200) recording.push(car.x,car.y,car.angle);
    const gate = event.gates[splits.length];
    if (Math.hypot(car.x-gate.x,car.y-gate.y)>gate.width+10) return ticks===1 ? {type:"go"} : null;
    const delta = event.best ? (ticks-event.best[splits.length])/60 : null;
    splits.push(ticks);
    if (splits.length<event.gates.length) return {type:"gate", delta, gate};
    const record = !event.best || delta<0;
    if (record) {
      event.best = splits;
      event.ghost = ticks<=7200 ? recording : [];
      try { localStorage.setItem(event.key,JSON.stringify({splits:event.best,ghost:event.ghost})); } catch {}
    }
    return {type:"finish", delta, record, ticks, medal:medal(event,ticks), gate};
  }

  function draw(ctx,seconds) {
    if (!event || splits.length===event.gates.length) return;
    const gate = event.gates[splits.length], next = event.gates[splits.length+1];
    const end = !next;
    for (const [item,alpha] of [[next,0.32],[gate,1]]) {
      if (!item) continue;
      ctx.save();
      ctx.translate(item.x,item.y);
      ctx.rotate(item.angle);
      ctx.globalAlpha = alpha;
      const width = item.width;
      if (item===gate && end) {
        for (let i=0; i<12; i++) for (let row=0; row<2; row++) {
          ctx.fillStyle = (i+row)%2 ? "#fff" : "#15202e";
          ctx.fillRect(row*5-5,-width+i*width/6,5,width/6);
        }
      } else {
        const sweep = ctx.createLinearGradient(-16,0,6,0);
        sweep.addColorStop(0,"#7affeb00");
        sweep.addColorStop(1,"#7affebaa");
        ctx.fillStyle = sweep;
        ctx.fillRect(-16-3*Math.sin(seconds*5),-width,22+3*Math.sin(seconds*5),2*width);
      }
      for (const sign of [-1,1]) {
        ctx.fillStyle = "#112739";
        ctx.beginPath(); ctx.arc(0,sign*(width+1),4.6,0,7); ctx.fill();
        ctx.fillStyle = end ? "#ffd27a" : "#7affeb";
        ctx.beginPath(); ctx.arc(0,sign*(width+1),2.9,0,7); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawGhost(ctx,sprite) {
    if (!event || !ticks || splits.length===event.gates.length) return;
    const frame = Math.floor(ticks/6)*3, {ghost} = event;
    if (frame+5>=ghost.length) return;
    const sample = i => ghost[i]+(ghost[i+3]-ghost[i])*(ticks%6)/6;
    ctx.save();
    ctx.translate(sample(frame),sample(frame+1));
    ctx.rotate(sample(frame+2));
    ctx.globalAlpha = 0.4;
    ctx.drawImage(sprite,-9,-13.5,18,27);
    ctx.restore();
  }

  return {
    events, begin, step, draw, drawGhost, format, medal,
    end() { event = null; },
    get active() { return Boolean(event); },
    get event() { return event; },
    get finished() { return Boolean(event) && splits.length===event.gates.length; },
    get ticks() { return ticks; },
    get gate() { return event?.gates[splits.length] ?? null; },
    get progress() { return event ? `${splits.length} / ${event.gates.length}` : ""; }
  };
}
