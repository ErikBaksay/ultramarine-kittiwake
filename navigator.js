"use strict";

// A polyline with fast lookup by distance travelled.
function createRoute(points) {
  const starts = [0];
  for (let i=1; i<points.length; i++) {
    starts.push(starts[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  }
  const length = starts.at(-1);

  function sample(distance) {
    const d = Math.max(0,Math.min(length,distance));
    let first = 0, last = Math.max(0,points.length-2);
    while (first < last) {
      const middle = Math.ceil((first+last)/2);
      if (starts[middle] <= d) first = middle;
      else last = middle-1;
    }
    const a = points[first], b = points[first+1] ?? a;
    const span = (starts[first+1] ?? starts[first])-starts[first];
    const t = span ? (d-starts[first])/span : 0;
    const dx = b[0]-a[0], dy = b[1]-a[1];
    return {x:a[0]+dx*t, y:a[1]+dy*t, width:a[2]+(b[2]-a[2])*t, angle:Math.atan2(dx,-dy)};
  }

  // A heading averaged across a short span, so vehicles sweep through polyline corners.
  function heading(distance, reach=16) {
    const a = sample(distance-reach), b = sample(distance+reach);
    return Math.atan2(b.x-a.x,a.y-b.y);
  }

  function project(x,y) {
    let best = 0, gap = Infinity;
    for (let i=1; i<points.length; i++) {
      const a = points[i-1], b = points[i];
      const dx = b[0]-a[0], dy = b[1]-a[1], square = dx*dx+dy*dy;
      const t = square ? Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/square)) : 0;
      const distance = Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);
      if (distance < gap) {
        gap = distance;
        best = starts[i-1]+t*Math.sqrt(square);
      }
    }
    return {distance:best, gap};
  }

  return {points, length, sample, heading, project};
}

// Shortest drives across the connected road network.
function createNavigator(paths) {
  const nodes = [], first = [];
  const link = (a,b,cost) => {
    nodes[a].links.push({to:b,cost});
    nodes[b].links.push({to:a,cost});
  };
  paths.forEach((path,index) => {
    first[index] = nodes.length;
    path.forEach(([x,y,width],i) => {
      nodes.push({x,y,width,links:[]});
      // Prefer the main road over an equally short cut through an alley.
      const detour = 1+Math.max(0,20-width)/20;
      if (i) link(nodes.length-2,nodes.length-1,Math.hypot(x-path[i-1][0],y-path[i-1][1])*detour);
    });
  });

  function closest(x,y,skip=-1,limit=Infinity) {
    let best = null, gap = limit;
    paths.forEach((path,index) => {
      if (index === skip) return;
      for (let i=1; i<path.length; i++) {
        const [ax,ay] = path[i-1], dx = path[i][0]-ax, dy = path[i][1]-ay;
        const t = Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy || 1)));
        const distance = Math.hypot(x-ax-dx*t,y-ay-dy*t);
        if (distance < gap) {
          gap = distance;
          best = {node:first[index]+i-1, t, span:Math.hypot(dx,dy), gap};
        }
      }
    });
    return best;
  }

  paths.forEach((path,index) => {
    for (const i of [0,path.length-1]) {
      const [x,y,width] = path[i];
      paths.forEach((other,otherIndex) => {
        if (otherIndex === index) return;
        let best = null, gap = width;
        for (let k=1; k<other.length; k++) {
          const [ax,ay] = other[k-1], dx = other[k][0]-ax, dy = other[k][1]-ay;
          const t = Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy || 1)));
          const distance = Math.hypot(x-ax-dx*t,y-ay-dy*t);
          if (distance < gap) {
            gap = distance;
            best = k;
          }
        }
        if (!best) return;
        for (const k of [best-1,best]) {
          link(first[index]+i,first[otherIndex]+k,Math.hypot(x-other[k][0],y-other[k][1]));
        }
      });
    }
  });

  function route(x,y,goal) {
    const cost = new Float64Array(nodes.length).fill(Infinity);
    const from = new Int32Array(nodes.length).fill(-1);
    const heap = [];
    const push = (id,value) => {
      let i = heap.length;
      heap.push([value,id]);
      while (i) {
        const parent = (i-1)>>1;
        if (heap[parent][0] <= heap[i][0]) break;
        [heap[parent],heap[i]] = [heap[i],heap[parent]];
        i = parent;
      }
    };
    const pop = () => {
      const top = heap[0], end = heap.pop();
      if (heap.length) {
        heap[0] = end;
        for (let i=0;;) {
          let next = i;
          for (const child of [2*i+1,2*i+2]) if (child<heap.length && heap[child][0]<heap[next][0]) next = child;
          if (next === i) break;
          [heap[next],heap[i]] = [heap[i],heap[next]];
          i = next;
        }
      }
      return top;
    };
    const start = closest(x,y);
    for (const [id,value] of [[start.node,start.t*start.span],[start.node+1,(1-start.t)*start.span]]) {
      cost[id] = value;
      push(id,value);
    }
    while (heap.length) {
      const [value,id] = pop();
      if (id === goal) break;
      if (value > cost[id]) continue;
      for (const {to,cost:step} of nodes[id].links) {
        if (value+step >= cost[to]) continue;
        cost[to] = value+step;
        from[to] = id;
        push(to,cost[to]);
      }
    }
    if (!Number.isFinite(cost[goal])) return null;
    const points = [];
    for (let id=goal; id>=0; id=from[id]) {
      const {x,y,width} = nodes[id], next = points.at(-1);
      if (!next || Math.hypot(next[0]-x,next[1]-y)>1) points.push([x,y,width]);
    }
    const a = nodes[start.node], b = nodes[start.node+1];
    points.push([a.x+(b.x-a.x)*start.t,a.y+(b.y-a.y)*start.t,a.width]);
    return createRoute(points.reverse());
  }

  function nearestNode(x,y) {
    let best = 0, gap = Infinity;
    nodes.forEach((node,id) => {
      const distance = Math.hypot(node.x-x,node.y-y);
      if (distance < gap) { gap = distance; best = id; }
    });
    return best;
  }

  return {nodes, route, nearestNode};
}
