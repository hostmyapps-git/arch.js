import { tokenize } from './lexer.js';
import { sidePort } from './routing-options.js';

const limit = 1e7;
const pointOK = point => Number.isFinite(point?.x) && Number.isFinite(point?.y) &&
  Math.abs(point.x) <= limit && Math.abs(point.y) <= limit;
export const roundedPoint = ({x,y}, precision = 10) => ({x:Math.round(x*precision)/precision,y:Math.round(y*precision)/precision});
export const layoutGridSize = 16;
const snap = value => Math.round(value/layoutGridSize)*layoutGridSize;
export const snappedPoint = ({x,y}) => ({x:snap(x),y:snap(y)});
export const portSides = ['top','right','bottom','left'];
const portOK = port => portSides.includes(port?.side) &&
  Number.isFinite(port.position) && port.position>=0 && port.position<=1;
const clampFraction = value => Math.min(1,Math.max(0,value));

export function nearestPort(box, point, preferred, snapping = false) {
  const horizontal = clampFraction((point.x-box.x)/box.width);
  const vertical = clampFraction((point.y-box.y)/box.height);
  let best, closest = Infinity;
  for (const side of portSides) {
    const position = side==='top'||side==='bottom' ? horizontal : vertical;
    const at = sidePort(box,side,position);
    const distance = (point.x-at.x)**2+(point.y-at.y)**2;
    if (distance<closest || distance===closest && side===preferred) {
      best={side,position};
      closest=distance;
    }
  }
  const alongX=best.side==='top'||best.side==='bottom';
  const start=alongX?box.x:box.y, length=alongX?box.width:box.height;
  const position=snapping ? clampFraction((snap(start+best.position*length)-start)/length) : best.position;
  // Keep the normalized DSL fraction close to the visible grid line,
  // including when a card's width is not divisible by the grid size.
  return {side:best.side,position:Math.round(position*1e6)/1e6};
}

function routeEdits(data) {
  // Layouts saved before port editing stored only an array of waypoints.
  const via=Array.isArray(data) ? data : data?.via;
  const route={};
  if (Array.isArray(via) && via.length>0 && via.length<=128 && via.every(pointOK)) route.via=via;
  for (const end of ['from','to']) if (portOK(data?.[end])) route[end]={side:data[end].side,position:data[end].position};
  return route;
}

export function editableItems(graph) {
  const nodes = new Map(graph.nodes.filter(node=>!node.treeGroup && !node.referenceOnly).map(node=>[node.id,node]));
  const edges = new Map(graph.edges.filter(edge=>edge.editableRoute && !edge.embeddedGroup).map(edge=>[edge.id,edge]));
  return {nodes,edges};
}

export function readLayoutEdits(data, {nodes,edges}) {
  const entries = (key, items, valid) => Object.entries(data?.[key] ?? {}).filter(([id,value])=>items.has(id)&&valid(value));
  return {
    places:new Map(entries('places',nodes,pointOK)),
    routes:new Map(Object.entries(data?.routes ?? {}).filter(([id])=>edges.has(id))
      .map(([id,value])=>[id,routeEdits(value)]).filter(([,route])=>Object.keys(route).length))
  };
}

export function withLayoutEdits(model, view, {places,routes}) {
  return {...model,views:model.views.map(raw=>raw.id!==view.id ? raw : {
    ...raw,
    places:{...raw.places,...Object.fromEntries([...places].map(([id,at])=>{
      const {size} = view.places[id] ?? {};
      return [id,{at,...(size ? {size} : {}),loc:raw.places[id]?.loc??raw.loc}];
    }))},
    routes:{...raw.routes,...Object.fromEntries([...routes].map(([id,route])=>[id,{...raw.routes[id],...route,loc:raw.routes[id]?.loc??raw.loc}]))}
  })};
}

function pair({x,y}) { return `(${x}, ${y})`; }

export function alternateLayout(model, view, {places,routes}) {
  const taken = new Set(model.views.map(({id})=>id));
  const base = `${view.id}_manual`;
  let id = base, next = 2;
  while (taken.has(id)) id = `${base}_${next++}`;
  const lines = [`view ${id} ${JSON.stringify(view.title + ' · Manual')} {`,`  extends ${view.id}`];
  for (const [node, at] of places) {
    const size = view.places[node]?.size;
    lines.push(`  place ${node} at ${pair(at)}${size ? ' size '+pair(size) : ''}`);
  }
  for (const [edge, {from,to,via}] of routes) {
    const fields = [];
    if (from) fields.push(`from ${from.side} ${from.position}`);
    if (to) fields.push(`to ${to.side} ${to.position}`);
    if (via) fields.push(`via ${via.map(pair).join(', ')}`);
    lines.push(`  route ${edge} { ${fields.join(' ')} }`);
  }
  return {id,dsl:[...lines,'}'].join('\n')};
}

export function addLayoutView(source, {dsl}) {
  // The lexer distinguishes the final brace from braces in comments or strings.
  const end = tokenize(source).at(-2);
  if (end?.type!=='}') throw new Error('Open an architecture document before adding a layout view');
  const lines = source.split('\n'), final = lines[end.line-1];
  const before = [...lines.slice(0,end.line-1),final.slice(0,end.column-1)].join('\n');
  return before+'\n'+dsl.split('\n').map(line=>'  '+line).join('\n')+'\n'+
    [final.slice(end.column-1),...lines.slice(end.line)].join('\n');
}
