const point = (x,y) => ({x,y});

function portStub(port, toward) {
  if (!port.direction) return port.at;
  const [dx,dy] = port.direction, {at,bounds} = port;
  const distance = dx*(toward.x-at.x) + dy*(toward.y-at.y);
  // For a tapered symbol, first leave its surrounding box before turning.
  const bound = dx ? (dx > 0 ? bounds.x+bounds.width-at.x : at.x-bounds.x) :
    (dy > 0 ? bounds.y+bounds.height-at.y : at.y-bounds.y);
  const clearance = distance > 0 ? Math.min(16,distance/2) : 16;
  const length = Math.max(0,bound) + clearance;
  return point(at.x+dx*length,at.y+dy*length);
}

function cutsBox(a,b,box) {
  if (a.x === b.x) return a.x > box.x && a.x < box.x+box.width &&
    Math.max(a.y,b.y) > box.y && Math.min(a.y,b.y) < box.y+box.height && a.y !== b.y;
  return a.y > box.y && a.y < box.y+box.height && Math.max(a.x,b.x) > box.x && Math.min(a.x,b.x) < box.x+box.width;
}

export function compactPortPath(points) {
  const path = [];
  for (const next of points) {
    const a = path.at(-2), b = path.at(-1);
    if (b && b.x === next.x && b.y === next.y) continue;
    if (a && ((a.x === b.x && b.x === next.x && (b.y-a.y)*(next.y-b.y) > 0) ||
      (a.y === b.y && b.y === next.y && (b.x-a.x)*(next.x-b.x) > 0))) path.pop();
    path.push(next);
  }
  return path;
}

// Prefer a direct orthogonal connection between the outward stubs. Add a
// detour around endpoint boxes when a port faces away from the other end.
export function connectPorts(start,end,boxes,routing) {
  const a = portStub(start,end.at), b = portStub(end,start.at);
  const xPath = x => [a,point(x,a.y),point(x,b.y),b];
  const yPath = y => [a,point(a.x,y),point(b.x,y),b];
  const xMid = xPath((a.x+b.x)/2), yMid = yPath((a.y+b.y)/2);
  const candidates = start.direction?.[1] ? [yMid,xMid] : [xMid,yMid];
  candidates.push([a,point(b.x,a.y),b],[a,point(a.x,b.y),b],
    xPath(Math.min(a.x,b.x,...boxes.map(box=>box.x))-16),
    xPath(Math.max(a.x,b.x,...boxes.map(box=>box.x+box.width))+16),
    yPath(Math.min(a.y,b.y,...boxes.map(box=>box.y))-16),
    yPath(Math.max(a.y,b.y,...boxes.map(box=>box.y+box.height))+16));
  if (routing?.bounds) {
    const {left,right,top,bottom}=routing.bounds;
    candidates.push(xPath(left-16),xPath(right+16),yPath(top-16),yPath(bottom+16));
    // Shift the first elbow independently when a detour would otherwise
    // follow an existing rail immediately after leaving the source port.
    for (const offset of [-16,16]) {
      const x=a.x+offset, y=a.y+offset;
      for (const rail of [top-16,bottom+16]) candidates.push([a,point(x,a.y),point(x,rail),point(b.x,rail),b]);
      for (const rail of [left-16,right+16]) candidates.push([a,point(a.x,y),point(rail,y),point(rail,b.y),b]);
    }
  }
  let best, fewestCuts = Infinity, leastShared = Infinity, shortest = Infinity;
  for (const candidate of candidates) {
    let cuts = 0, length = 0;
    for (let i=1;i<candidate.length;i++) {
      const previous = candidate[i-1], next = candidate[i];
      length += Math.abs(next.x-previous.x)+Math.abs(next.y-previous.y);
      for (const box of boxes) if (cutsBox(previous,next,box)) cuts++;
    }
    if (cuts > fewestCuts || !routing && cuts === fewestCuts && length > shortest) continue;
    // Include the stubs when counting bends. An L and a path with several
    // extra bends can have identical Manhattan length between the ports.
    const path = compactPortPath([start.at,...candidate,end.at]);
    const shared=routing?.overlap(path)??0;
    if (cuts < fewestCuts || shared < leastShared || shared===leastShared &&
      (length<shortest || length===shortest && path.length<best.length)) {
      best=path; fewestCuts=cuts; leastShared=shared; shortest=length;
    }
  }
  return best;
}

// Preserve explicit waypoints in order. Route the endpoint legs with stubs
// and use deterministic orthogonal elbows between authored waypoints.
export function connectWaypoints(start,end,via,firstBoxes,lastBoxes,routing) {
  const points = connectPorts(start,{at:via[0]},firstBoxes,routing);
  for (let i=1;i<via.length;i++) {
    const a = via[i-1], b = via[i];
    if (a.x !== b.x && a.y !== b.y) points.push(point(b.x,a.y));
    points.push(b);
  }
  points.push(...connectPorts({at:via.at(-1)},end,lastBoxes,routing).slice(1));
  return points;
}
