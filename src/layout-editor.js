import { alternateLayout, editableItems, layoutGridSize, nearestPort, portSides, readLayoutEdits, roundedPoint, snappedPoint, withLayoutEdits } from './layout-edits.js';
import { sidePort } from './routing-options.js';
import { sourceTokens } from './source-highlight.js';

const editors = new WeakMap();
const memories = new WeakMap();
const styled = new WeakSet();
const svgNS = 'http://www.w3.org/2000/svg';
const keys = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
let nextGridId = 0;

function installStyle(doc) {
  if (styled.has(doc)) return;
  const style = doc.createElement('style');
  style.textContent = `
    .arch-layout-tools{box-sizing:border-box;min-width:0;padding:8px 12px;color:#253353;background:#f8f9fd;border-bottom:1px solid #dfe5f0;font:13px/1.45 system-ui,sans-serif;white-space:normal}
    .arch-layout-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .arch-layout-snap:not([hidden]){display:inline-flex;align-items:center;gap:4px;cursor:pointer}
    .arch-layout-snap input{accent-color:#4654d7}
    .arch-layout-switch{display:inline-flex;gap:2px;padding:2px;background:#e8ecf7;border-radius:7px}
    .arch-layout-tools button,.arch-layout-tools summary{font:inherit;color:inherit;cursor:pointer}
    .arch-layout-tools button{border:1px solid #cdd6eb;border-radius:5px;background:#fff;padding:3px 8px}
    .arch-layout-tools .arch-layout-switch button{border-color:transparent;background:transparent}
    .arch-layout-tools .arch-layout-switch button[aria-pressed=true]{background:white;color:#243ca4;font-weight:650}
    .arch-layout-tools button:disabled{opacity:.5;cursor:default}
    .arch-layout-tools details{margin-top:5px}
    .arch-layout-tools pre{box-sizing:border-box;overflow:auto;max-height:105px;margin:6px 0;padding:8px;border:1px solid #dfe5f0;border-radius:6px;background:white;white-space:pre;font:12px/1.5 ui-monospace,monospace}
    .arch-layout-tools p{margin:4px 0 0;color:#526180;font-size:12px}
    .arch-layout-tools [data-kind=keyword]{color:#5741b3}
    .arch-layout-tools [data-kind=string]{color:#176847}
    .arch-layout-tools [data-kind=number]{color:#92400e}
    .arch-layout-ports:not([hidden]){display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:5px}
    .arch-layout-ports fieldset{display:flex;align-items:center;gap:8px;margin:0;padding:2px 6px 5px;border:1px solid #dfe5f0;border-radius:6px}
    .arch-layout-ports legend{padding:0 3px;font-size:12px}
    .arch-layout-ports label{display:inline-flex;align-items:center;gap:3px}
    .arch-layout-ports select,.arch-layout-ports input{font:inherit;color:inherit;background:white;border:1px solid #cdd6eb;border-radius:4px;padding:2px 3px}
    .arch-layout-ports input{width:4.5em}
    [data-arch-layout-move],[data-arch-layout-waypoint],[data-arch-layout-port]{touch-action:none;cursor:grab!important}
    [data-arch-layout-selected]{outline:2px solid #5863ef;outline-offset:3px}
    [data-arch-layout-move]:focus-visible,[data-arch-layout-waypoint]:focus-visible,[data-arch-layout-port]:focus-visible,[data-arch-layout-edge]:focus-visible{outline:2px solid #5863ef;outline-offset:3px}
    [data-arch-layout-hit]{cursor:crosshair}
  `;
  doc.head.append(style);
  styled.add(doc);
}

function fallbackScope(host) {
  const path = [];
  while (host?.parentElement && !host.id) {
    const parent = host.parentElement;
    path.unshift(Array.prototype.indexOf.call(parent.children,host));
    host = parent;
  }
  return [host?.id,...path];
}

const midpoint = (a,b) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
function waypoints(edge) {
  if (edge.editableRoute.waypoints?.length) return [...edge.editableRoute.waypoints];
  const between = edge.points.slice(1,-1).filter((point,index,inner)=>{
    const previous = inner[index-1] ?? edge.points[0];
    return point.x!==previous.x || point.y!==previous.y;
  });
  return between.length ? between : [midpoint(edge.points[0],edge.points.at(-1))];
}

function insertWaypoint(edge, point, adjusted) {
  const points = waypoints(edge);
  const chain = [edge.points[0],...points,edge.points.at(-1)];
  let at = 0, nearest = Infinity;
  for (let i=0;i<chain.length-1;i++) {
    const a=chain[i], b=chain[i+1], dx=b.x-a.x, dy=b.y-a.y;
    const span=dx*dx+dy*dy;
    const t=span ? Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/span)) : 0;
    const distance=(point.x-a.x-t*dx)**2+(point.y-a.y-t*dy)**2;
    if (distance<nearest) { nearest=distance; at=i; }
  }
  return [...points.slice(0,at),adjusted,...points.slice(at)];
}

export function attachLayoutEditor(container, model, original, {render, paint, controls = container, scope, save} = {}) {
  const previous = editors.get(container);
  previous?.destroy();
  editors.delete(container);
  const {graph} = original ?? {};
  if (!graph?.view?.layoutEditing || graph.layouts || graph.layoutDiagnostics?.length || graph.syntaxDiagnostics?.length) return;
  const doc = container.ownerDocument, browser = doc.defaultView;
  const eligible = editableItems(graph);
  if (!eligible.nodes.size && !eligible.edges.size) return;
  const path = scope ?? container.closest('[data-arch-layout-key]')?.getAttribute('data-arch-layout-key') ?? fallbackScope(container);
  const key = 'archjs:layout:v1:'+JSON.stringify([doc.location.pathname,path,model.title,graph.profile.id,graph.view.id]);
  const memory = memories.get(container) ?? new Map();
  memories.set(container,memory);
  let data = memory.get(key);
  if (data===undefined) {
    try { data=JSON.parse(browser.localStorage.getItem(key)); } catch { /* In-memory edits also work on restricted origins. */ }
  }
  let edits = readLayoutEdits(data,eligible), undone;
  let snapping = data?.snap !== false;
  let manual = Boolean(previous?.key===key && previous.manual);
  let current = original, selected, handles, drag, grid;
  const gridId = `arch-layout-grid-${++nextGridId}`;

  installStyle(doc);
  const controller = new browser.AbortController(), signal=controller.signal;
  const tools=doc.createElement('div');
  tools.className='arch-layout-tools';
  const actions=doc.createElement('div');
  actions.className='arch-layout-actions';
  const toggle=doc.createElement('div');
  toggle.className='arch-layout-switch';
  toggle.setAttribute('role','group');
  toggle.setAttribute('aria-label','Diagram layout');
  const status=doc.createElement('p');
  status.setAttribute('role','status');
  const button = (parent, title, action) => {
    const target=doc.createElement('button');
    target.type='button';
    target.textContent=title;
    target.addEventListener('click',action);
    parent.append(target);
    return target;
  };
  const originalButton=button(toggle,'Original',()=>switchMode(false));
  const manualButton=button(toggle,'Manual',()=>switchMode(true));
  actions.append(toggle);
  const snapLabel=doc.createElement('label'), snapInput=doc.createElement('input');
  snapLabel.className='arch-layout-snap';
  snapInput.type='checkbox';
  snapInput.checked=snapping;
  snapLabel.append(snapInput,'Snap to grid');
  actions.append(snapLabel);
  snapInput.addEventListener('change',()=>{
    snapping=snapInput.checked;
    remember();
    drawGrid();
  });
  const undo=button(actions,'Undo',()=>{
    if (commit(undone)) {
      undone=undefined;
      updateTools();
    }
  });
  const reset=button(actions,'Reset selection',()=>{
    if (selected) {
      const {kind,id}=selected, remaining=new Map(edits[kind]);
      remaining.delete(id);
      commit({...edits,[kind]:remaining});
    }
  });
  const details=doc.createElement('details'), summary=doc.createElement('summary'), pre=doc.createElement('pre'), code=doc.createElement('code');
  summary.textContent='Layout DSL';
  pre.tabIndex=0;
  pre.setAttribute('aria-label','Suggested layout DSL');
  pre.append(code);
  details.append(summary,pre);
  const copy=button(details,'Copy layout DSL',async ()=>{
    try { await browser.navigator.clipboard.writeText(code.textContent); status.textContent='Layout DSL copied.'; }
    catch {
      const range=doc.createRange();
      range.selectNodeContents(code);
      doc.getSelection().removeAllRanges();
      doc.getSelection().addRange(range);
      status.textContent='Layout DSL selected for copying.';
    }
  });
  const add=save && button(details,'Add alternate view',()=>save(alternateLayout(model,graph.view,edits)));
  const ports=doc.createElement('div');
  ports.className='arch-layout-ports';
  const portFields = new Map();
  for (const [end,title] of [['from','Source'],['to','Target']]) {
    const group=doc.createElement('fieldset'), legend=doc.createElement('legend');
    legend.textContent=title;
    const side=doc.createElement('select'), offset=doc.createElement('input');
    for (const name of portSides) {
      const option=doc.createElement('option');
      option.value=name;
      option.textContent=name[0].toUpperCase()+name.slice(1);
      side.append(option);
    }
    offset.type='number';
    offset.min='0';
    offset.max='100';
    offset.step='0.1';
    group.append(legend);
    for (const [label,control] of [['Side',side],['Offset %',offset]]) {
      const field=doc.createElement('label');
      control.setAttribute('aria-label',`${title} ${label.toLowerCase()}`);
      field.append(label,control);
      group.append(field);
    }
    side.addEventListener('change',()=>{
      const dock=dockingPoint(end);
      setRoute(selected.id,{[end]:{side:side.value,position:dock.port.position}});
    });
    offset.addEventListener('change',()=>{
      if (!Number.isFinite(offset.valueAsNumber)) { updateTools(); return; }
      const position=Math.round(Math.min(100,Math.max(0,offset.valueAsNumber))*10)/1000;
      setRoute(selected.id,{[end]:{side:side.value,position}});
    });
    portFields.set(end,{side,offset});
    ports.append(group);
  }
  tools.append(actions,status,ports,details);

  function updateTools() {
    if (tools.parentNode!==controls) controls.append(tools);
    originalButton.setAttribute('aria-pressed',String(!manual));
    manualButton.setAttribute('aria-pressed',String(Boolean(manual)));
    const changed=edits.places.size+edits.routes.size>0;
    undo.hidden=reset.hidden=details.hidden=snapLabel.hidden=!manual;
    undo.disabled=!undone;
    reset.disabled=!selected || !edits[selected.kind].has(selected.id);
    copy.disabled=!changed;
    if (add) add.disabled=!changed;
    ports.hidden=!manual || selected?.kind!=='routes';
    if (!ports.hidden) for (const [end, {side,offset}] of portFields) {
      const {port}=dockingPoint(end);
      side.value=port.side;
      offset.value=String(Math.round(port.position*1000)/10);
    }
    if (!manual) return;
    for (const [id,glyph] of glyphs ?? []) glyph.toggleAttribute('data-arch-layout-selected',selected?.kind==='places' && selected.id===id);
    const dsl=changed ? alternateLayout(model,graph.view,edits).dsl : '';
    code.replaceChildren(...sourceTokens(dsl,'dsl').map(({kind,text})=>{
      const token=doc.createElement('span');
      token.dataset.kind=kind;
      token.textContent=text;
      return token;
    }));
    if (!changed) code.textContent='Move a card, waypoint or docking point to generate a view.';
  }

  function repaint(next) {
    const focused = tools.contains(doc.activeElement) ? doc.activeElement : null;
    current=next;
    paint(next);
    if (manual) decorate();
    updateTools();
    focused?.focus({preventScroll:true});
  }
  function preview(next) {
    return next.places.size || next.routes.size ? render(withLayoutEdits(model,graph.view,next)) : original;
  }
  function switchMode(value) {
    if (manual===value) return;
    try {
      const next=value ? preview(edits) : original;
      manual=value;
      selected=undefined;
      status.textContent=value ? 'Drag cards. Select a link to edit its waypoints or docking points.' : '';
      repaint(next);
    } catch (error) { status.textContent=error.message; }
  }
  function remember() {
    const saved={places:Object.fromEntries(edits.places),routes:Object.fromEntries(edits.routes),snap:snapping};
    memory.set(key,saved);
    try { browser.localStorage.setItem(key,JSON.stringify(saved)); } catch { /* Storage is optional. */ }
  }
  function commit(next, focus) {
    if (!next) return;
    try {
      const frame=preview(next);
      undone=edits;
      edits=next;
      remember();
      status.textContent='';
      repaint(frame);
      if (focus) focus()?.focus({preventScroll:true});
      return true;
    } catch (error) { status.textContent=error.message; }
  }

  function setRoute(id, patch, focus) {
    commit({...edits,routes:new Map(edits.routes).set(id,{...edits.routes.get(id),...patch})},focus);
  }

  const svgElement=(name,attrs) => {
    const node=doc.createElementNS(svgNS,name);
    for (const [attr,value] of Object.entries(attrs)) node.setAttribute(attr,value);
    return node;
  };
  function drawGrid() {
    grid?.remove();
    grid=undefined;
    if (!manual || !snapping) return;
    const canvas=container.querySelector('[data-node], [data-edge]')?.ownerSVGElement;
    if (!canvas) return;
    const {x,y,width,height}=canvas.viewBox.baseVal, half=layoutGridSize/2;
    const pattern=svgElement('pattern',{id:gridId,x:-half,y:-half,width:layoutGridSize,height:layoutGridSize,patternUnits:'userSpaceOnUse'});
    const dark=canvas.getAttribute('data-arch-svg')==='dark';
    pattern.append(svgElement('circle',{cx:half,cy:half,r:1.2,fill:dark?'#9ca8d0':'#6b7da7','fill-opacity':dark ? .52 : .32}));
    grid=svgElement('g',{'data-arch-layout-grid':'','aria-hidden':'true','pointer-events':'none'});
    grid.append(pattern,svgElement('rect',{x,y,width,height,fill:`url(#${gridId})`}));
    // Keep the grid above the canvas background and behind the diagram.
    const foreground=canvas.querySelector(':scope > [data-node], :scope > [data-edge], :scope > [data-embed], :scope > [data-shared-path]');
    canvas.insertBefore(grid,foreground);
  }
  let nodes, edges, glyphs;
  function decorate() {
    ({nodes,edges}=editableItems(current.graph));
    glyphs=new Map();
    for (const element of container.querySelectorAll('[data-node]')) {
      const card=nodes.get(element.dataset.node);
      if (!card || element.closest('[data-reference-node]')) continue;
      element.dataset.archLayoutMove=card.id;
      element.setAttribute('tabindex','0');
      element.setAttribute('aria-label',`Move ${card.title || card.id} with the arrow keys`);
      glyphs.set(card.id,element);
    }
    for (const element of container.querySelectorAll('g[data-edge]')) {
      const edge=edges.get(element.dataset.edge);
      if (!edge) continue;
      element.dataset.archLayoutEdge=edge.id;
      element.setAttribute('tabindex','0');
      element.setAttribute('aria-label',`Edit route for ${edge.title || edge.id}`);
      element.append(svgElement('path',{d:edge.d,fill:'none',stroke:'transparent','stroke-width':16,
        'vector-effect':'non-scaling-stroke','pointer-events':'stroke','data-arch-layout-hit':''}));
    }
    drawGrid();
    drawHandles();
  }
  function dockingPoint(end) {
    const edge=edges.get(selected.id), from=end==='from';
    const box=current.graph.nodes.find(node=>node.id===(from?edge.source:edge.target));
    const at=from?edge.points[0]:edge.points.at(-1);
    return {box,at,port:nearestPort(box,at,edge.editableRoute[end])};
  }

  function drawHandles() {
    handles?.remove();
    handles=undefined;
    const edge=selected?.kind==='routes' && edges.get(selected.id);
    if (!edge) return;
    const canvas=container.querySelector('[data-arch-layout-edge]')?.ownerSVGElement;
    if (!canvas) return;
    handles=svgElement('g',{'aria-label':'Relationship route handles'});
    handles.append(svgElement('path',{d:edge.d,fill:'none',stroke:'#5965e4','stroke-width':2,
      'vector-effect':'non-scaling-stroke','pointer-events':'none'}));
    const radius=7/Math.max(.15,Math.abs(canvas.getScreenCTM()?.a ?? 1));
    waypoints(edge).forEach(({x,y},index)=>handles.append(svgElement('circle',{
      cx:x,cy:y,r:radius,fill:'white',stroke:'#4654d7','stroke-width':2,'vector-effect':'non-scaling-stroke',
      tabindex:0,'aria-label':`Move waypoint ${index+1} with the arrow keys`,'data-arch-layout-waypoint':index
    })));
    for (const [end,title] of [['from','Source'],['to','Target']]) {
      const {at,port}=dockingPoint(end);
      const handle=svgElement('rect',{x:at.x-radius,y:at.y-radius,width:radius*2,height:radius*2,rx:radius/4,
        fill:'#4654d7',stroke:'white','stroke-width':2,'vector-effect':'non-scaling-stroke',
        tabindex:0,'aria-label':`${title} docking point on ${port.side} at ${Math.round(port.position*1000)/10}%`,
        'data-arch-layout-port':end});
      handles.append(handle);
    }
    canvas.append(handles);
  }
  function select(kind,id) {
    selected={kind,id};
    status.textContent=kind==='routes' ? 'Drag square handles to change docking points. Double-click the link to add a waypoint.' : '';
    drawHandles();
    updateTools();
  }

  function point(event,matrix) {
    return new browser.DOMPoint(event.clientX,event.clientY).matrixTransform(matrix);
  }
  function movingItem(event) {
    const port=event.target.closest?.('[data-arch-layout-port]');
    if (port) return {kind:'routes',id:selected.id,end:port.dataset.archLayoutPort,element:port};
    const handle=event.target.closest?.('[data-arch-layout-waypoint]');
    if (handle) return {kind:'routes',id:selected.id,index:Number(handle.dataset.archLayoutWaypoint),element:handle};
    const card=event.target.closest?.('[data-arch-layout-move]');
    if (card) return {kind:'places',id:card.dataset.archLayoutMove,element:card};
  }
  function relationship(event) {
    const element=event.target.closest?.('[data-arch-layout-edge], [data-label-for]');
    return element?.dataset.archLayoutEdge ?? element?.dataset.labelFor;
  }
  function geometryFor({kind,id,index,end}) {
    if (end) return dockingPoint(end);
    if (kind==='routes') return {at:waypoints(edges.get(id))[index]};
    const at=nodes.get(id), parent=current.graph.nodes.find(item=>item.id===at.parent);
    return {at,origin:parent && {x:parent.x+parent.contentOffset.x,y:parent.y+parent.contentOffset.y}};
  }
  function adjustedPosition({at,box,port,origin},dx,dy) {
    const point={x:at.x+dx,y:at.y+dy};
    if (port) {
      const {side,position}=nearestPort(box,point,port.side,snapping);
      return {at:sidePort(box,side,position),port:{side,position}};
    }
    const next=snapping ? snappedPoint(point) : roundedPoint(point);
    // A card in a package must stay within its content area. Use the first
    // grid line inside the package when the pointer leaves that area.
    if (origin) for (const axis of ['x','y']) {
      const minimum=snapping ? Math.ceil(origin[axis]/layoutGridSize)*layoutGridSize : origin[axis];
      next[axis]=Math.max(next[axis],minimum);
    }
    return {at:next};
  }
  function change(item, dx,dy, keepFocus=false) {
    const {kind,id,index,end}=item, geometry=geometryFor(item);
    const {at,port}=adjustedPosition(geometry,dx,dy);
    if (at.x===geometry.at.x && at.y===geometry.at.y && (!port || port.side===geometry.port.side)) return;
    if (kind==='places') {
      const local=geometry.origin ? roundedPoint({x:at.x-geometry.origin.x,y:at.y-geometry.origin.y},1e6) : at;
      commit({...edits,places:new Map(edits.places).set(id,local)},keepFocus && (()=>glyphs.get(id)));
    } else if (end) {
      setRoute(id,{[end]:port},keepFocus && (()=>handles?.querySelector(`[data-arch-layout-port="${end}"]`)));
    } else {
      const via=waypoints(edges.get(id));
      via[index]=at;
      setRoute(id,{via},keepFocus && (()=>handles?.children[index+1]));
    }
  }
  container.addEventListener('pointerdown',event=>{
    if (!manual || drag || event.button!==0) return;
    const item=movingItem(event), edgeId=relationship(event);
    if (!item && !edges.has(edgeId)) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (!item) { select('routes',edgeId); return; }
    if (item.kind==='places') select(item.kind,item.id);
    const matrix=item.element.ownerSVGElement.getScreenCTM()?.inverse();
    if (!matrix) return;
    drag={...item,matrix,start:point(event,matrix),geometry:geometryFor(item),pointer:event.pointerId,transform:item.element.getAttribute('transform')};
    container.setPointerCapture(event.pointerId);
  },{signal,capture:true});
  container.addEventListener('pointermove',event=>{
    if (drag?.pointer!==event.pointerId) return;
    const now=point(event,drag.matrix);
    const {at}=adjustedPosition(drag.geometry,now.x-drag.start.x,now.y-drag.start.y);
    const dx=at.x-drag.geometry.at.x, dy=at.y-drag.geometry.at.y;
    drag.element.setAttribute('transform',`${drag.transform ?? ''} translate(${dx} ${dy})`);
  },{signal});
  function finish(event, apply) {
    if (drag?.pointer!==event.pointerId) return;
    const item=drag;
    drag=undefined;
    if (item.transform===null) item.element.removeAttribute('transform');
    else item.element.setAttribute('transform',item.transform);
    if (apply) {
      const now=point(event,item.matrix), dx=now.x-item.start.x, dy=now.y-item.start.y;
      if (Math.hypot(dx,dy)>.5) change(item,dx,dy);
    }
  }
  container.addEventListener('pointerup',event=>finish(event,true),{signal});
  container.addEventListener('lostpointercapture',event=>finish(event,false),{signal});
  container.addEventListener('click',event=>{
    if (manual && (movingItem(event) || edges.has(relationship(event)))) event.stopImmediatePropagation();
  },{signal,capture:true});
  container.addEventListener('dblclick',event=>{
    const id=manual && relationship(event), edge=edges?.get(id);
    if (!edge) return;
    const matrix=event.target.ownerSVGElement?.getScreenCTM()?.inverse();
    if (!matrix || waypoints(edge).length>=128) return;
    select('routes',id);
    const at=point(event,matrix);
    const {at:adjusted}=adjustedPosition({at},0,0);
    setRoute(id,{via:insertWaypoint(edge,at,adjusted)});
  },{signal});
  container.addEventListener('keydown',event=>{
    if (!manual) return;
    const item=movingItem(event), delta=keys[event.key], id=relationship(event);
    if (item && delta) {
      event.preventDefault();
      event.stopImmediatePropagation();
      selected={kind:item.kind,id:item.id};
      const step=snapping ? layoutGridSize*(event.shiftKey ? 4 : 1) : event.shiftKey ? 20 : 2;
      change(item,delta[0]*step,delta[1]*step,true);
    } else if (edges.has(id) && (event.key==='Enter'||event.key===' ')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      select('routes',id);
      handles?.children[1]?.focus();
    }
  },{signal,capture:true});

  if (manual) {
    try { repaint(preview(edits)); }
    catch (error) { manual=false; status.textContent=error.message; }
  }
  updateTools();
  editors.set(container,{key,get manual(){return manual;},destroy:()=>{
    controller.abort();
    tools.remove();
    handles?.remove();
    grid?.remove();
  }});
}
