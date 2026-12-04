import {validationMarkersSVG} from './validation-mode.js';
import { ArchError } from './errors.js';
import { cardShadowFilter, escape, num } from './svg-values.js';
import { singleLine } from './text-layout.js';
import { defaultIcon, getIcon } from './icons.js';
import { contrast, foreground, composite, DEFAULT_BACKGROUND_OPACITY } from './colors.js';
import { toDiagramSVG } from './diagrams.js';
import { iconifyMarkup } from './iconify.js';
import { metaSVG } from './meta.js';
import {effectiveDasharray} from './route-styles.js';
import { backgroundImageMarkup, nodeBackgroundMarkup } from './background-images.js';
import { viewBackground } from './view-background.js';
import { crossingBridges } from './route-crossings.js';
import { dashedOverlaps } from './dashed-overlaps.js';
import { traceLinearPath } from './svg-path.js';

let serial = 0;
let iconSerial = 0;
const accents = { person: '#64748b', system: '#4f46e5', application: '#6366f1', service: '#0d9488',
  component: '#8b5cf6', database: '#d97706', queue: '#db8b22', interface: '#0891b2',
  capability: '#9333ea', process: '#0284c7', artifact: '#64748b', node: '#475569', package: '#64748b' };
const conflictInk = dark => dark ? '#f87171' : '#b91c1c';
const iconPaths = new WeakMap();

function iconMarkup(icon, name, x, y, size, scope) {
  const scale = size / Math.max(icon.width, icon.height);
  let geometry;
  if (icon.tree) geometry=iconifyMarkup(icon,scope);
  else {
    geometry=iconPaths.get(icon);
    if (geometry===undefined) {
      geometry=icon.paths.map(p=>`<path d="${escape(p.d)}" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linecap="${p.linecap}" stroke-linejoin="${p.linejoin}" fill-rule="${p.fillRule}" opacity="${p.opacity}" fill-opacity="${p.fillOpacity}" stroke-opacity="${p.strokeOpacity}"/>`).join('');
      iconPaths.set(icon,geometry);
    }
  }
  return `<g data-icon="${escape(name)}" transform="translate(${num(x)} ${num(y)}) scale(${num(scale)})">${geometry}</g>`;
}

export function renderIconToString(name, { size = 24, title = name, idPrefix = `arch-icon-${++iconSerial}` } = {}) {
  if (!Number.isFinite(size) || size <= 0 || size > 512) throw new ArchError('icon size must be greater than 0 and at most 512');
  if (typeof idPrefix !== 'string' || !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(idPrefix)) throw new ArchError('Invalid idPrefix');
  const icon = getIcon(name), longest = Math.max(icon.width, icon.height);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${icon.width} ${icon.height}" width="${num(size * icon.width / longest)}" height="${num(size * icon.height / longest)}" role="img" aria-label="${escape(title)}"><title>${escape(title)}</title>${iconMarkup(icon, name, 0, 0, longest, idPrefix)}</svg>`;
}

function linesMarkup(lines, x, y, size, color, weight = 400, lineHeight = 17, anchor = 'start') {
  return `<text x="${num(x)}" y="${num(y)}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${lines.map((line, i) => `<tspan x="${num(x)}" dy="${i ? lineHeight : 0}">${escape(line)}</tspan>`).join('')}</text>`;
}

function nodeMarkup(node, palette, prefix, backdrop = palette.bg, iconScope = prefix) {
  const { width: w, height: h } = node;
  const cardRect = `x="0.75" y="0.75" width="${num(w-1.5)}" height="${num(h-1.5)}"`;
  const background = shape => nodeBackgroundMarkup(node, `${iconScope}-background-${node.id}`, num(w), num(h), shape);
  let accent = node.accent ?? accents[node.template] ?? accents.node;
  if (palette.dark) {
    const hex = accent.slice(1), full = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex;
    accent = '#' + full.match(/../g).map(c => Math.round(parseInt(c, 16) * .62 + 255 * .38).toString(16).padStart(2, '0')).join('');
  }
  const opacity = node.opacity ?? (node.backgroundColor ? DEFAULT_BACKGROUND_OPACITY : 1);
  if (node.backgroundColor || node.opacity !== undefined) {
    const visibleColor = composite(node.backgroundColor ?? (node.container ? palette.package : palette.card), backdrop, opacity);
    const text = foreground(visibleColor);
    palette = { ...palette, card: node.backgroundColor ?? palette.card, package: node.backgroundColor ?? palette.package, text, muted: text, border: text };
    if (contrast(accent, visibleColor) < 4.5 || contrast(accent, composite(accent, visibleColor, 0.1)) < 4.5) accent = text;
  }
  const fillOpacity = node.backgroundColor || node.opacity !== undefined ? ` fill-opacity="${num(opacity)}"` : '';
  const title = `<title>${escape(node.title)} — ${escape(node.type)}${node.stereotype && node.stereotype !== node.type ? ` [${escape(node.stereotype)}]` : ''}${node.modelId ? ` [ID: ${escape(node.modelId)}]` : ''}${node.description ? `: ${escape(node.description)}` : ''}</title>`;
  const conflict = node.treeConflict;
  const outline = conflict ? `<rect ${cardRect} rx="${Math.min(12,h/2)}" fill="none" stroke="${conflictInk(palette.dark)}" stroke-width="2.5" pointer-events="none" aria-hidden="true"/>` : '';
  const attrs = `data-node="${escape(node.id)}"${conflict?' data-tree-conflict="child"':''}${node.modelId ? ` data-model-id="${escape(node.modelId)}"` : ''} data-type="${escape(node.type)}" data-template="${node.template}" data-icon-position="${node.iconPosition??(node.display==='logo'?'center':'left')}" transform="translate(${num(node.x)} ${num(node.y)})"`;
  if (node.template==='junction') {
    const fill=node.attributes?.kind==='or'?palette.bg:palette.text;
    return `<g class="arch-node" ${attrs}>${title}<circle cx="${num(w/2)}" cy="${num(h/2)}" r="${num(Math.min(w,h)/2-1)}" fill="${fill}" stroke="${conflict?conflictInk(palette.dark):palette.text}" stroke-width="2"/></g>`;
  }
  const iconName = node.icon ?? defaultIcon(node.template);
  if (node.display === 'logo') {
    let logo='';
    if(node.showIcon!==false) {
      const icon=getIcon(iconName,node.loc),scale=Math.min((w-32)/icon.width,(h-32)/icon.height);
      const width=icon.width*scale,height=icon.height*scale;
      const x=node.iconPosition==='left'?16:node.iconPosition==='right'?w-16-width:(w-width)/2;
      const y=node.iconPosition==='top'?16:node.iconPosition==='bottom'?h-16-height:(h-height)/2;
      logo=`<g color="${accent}">${iconMarkup(icon,iconName,x,y,Math.max(width,height),`${iconScope}-${node.id}-logo`)}</g>`;
    }
    return `<g class="arch-node" ${attrs} data-display="logo" tabindex="0" role="group" aria-label="${escape(`${node.title}, ${node.type}`)}">${title}
      <g filter="url(#${prefix}-shadow)"><rect ${cardRect} rx="13" fill="${palette.card}"${fillOpacity} stroke="${palette.border}"/></g>${background(`<rect ${cardRect} rx="13"/>`)}${logo}${outline}</g>`;
  }
  const iconBox=node.iconBox;
  let nodeIcon='';
  if(node.showIcon!==false) {
    const shapeIcon=getIcon(iconName,node.loc),glyphSize=node.container?22:17,glyphScale=glyphSize/Math.max(shapeIcon.width,shapeIcon.height);
    nodeIcon=iconMarkup(shapeIcon,iconName,iconBox.x+(iconBox.size-shapeIcon.width*glyphScale)/2,iconBox.y+(iconBox.size-shapeIcon.height*glyphScale)/2,glyphSize,`${iconScope}-${node.id}-icon`);
  }
  const propertyMarkup=()=>node.propertyRows?.length?`<g data-node-properties="true"><path d="M20 ${num(node.textStyle.propertyDividerY)} H${num(w-20)}" stroke="${palette.border}"/>${node.propertyRows.map(row=>`<g data-property="${escape(row.key)}"><title>${escape(row.full)}</title>${linesMarkup(row.lines,20,row.y,node.textStyle.description,palette.text,400,node.textStyle.descriptionLeading)}</g>`).join('')}</g>`:'';
  if (node.container) {
    const packageRect = `width="${num(w)}" height="${num(h)}" rx="18"`;
    return `<g class="arch-package" ${attrs}>${title}
      <rect ${packageRect} fill="${palette.package}"${fillOpacity} stroke="${palette.border}" stroke-dasharray="5 4"/>${background(`<rect ${packageRect}/>`)}
      <path d="M 0 ${num(node.headerHeight)} H ${num(w)}" stroke="${palette.border}"/>
      <g color="${accent}">${nodeIcon}</g>
      ${node.titleLines.length?linesMarkup(node.titleLines, node.packageTitleX, node.packageTitleY, node.packageTitleSize, palette.text, 650, node.textStyle.titleLeading):''}
      ${node.packageBadge?linesMarkup([node.packageBadge], node.packageBadgeX, node.packageBadgeY, node.textStyle.badge, palette.muted, 600, 17, 'end'):''}
      ${propertyMarkup()}
    </g>`;
  }
  let shapeTag = 'rect', shapeAttrs = `${cardRect} rx="${{interface:36,capability:24}[node.template] ?? 13}"`, fold = '';
  const shape = attrs => `<${shapeTag} ${shapeAttrs}${attrs}/>`;
  switch (node.template) {
    case 'database':
      shapeTag = 'path';
      shapeAttrs = `d="M1 15 C1 -3 ${num(w - 1)} -3 ${num(w - 1)} 15 V${num(h - 15)} C${num(w - 1)} ${num(h + 3)} 1 ${num(h + 3)} 1 ${num(h - 15)}Z"`;
      fold = `<path d="M1 15 C1 33 ${num(w - 1)} 33 ${num(w - 1)} 15" fill="none" stroke="${palette.border}"/>`;
      break;
    case 'process':
      shapeTag = 'path';
      shapeAttrs = `d="M1 1 H${num(w - 20)} L${num(w - 1)} ${num(h / 2)} L${num(w - 20)} ${num(h - 1)} H1 L13 ${num(h / 2)}Z"`;
      break;
    case 'artifact':
      shapeTag = 'path';
      shapeAttrs = `d="M1 1 H${num(w - 23)} L${num(w - 1)} 23 V${num(h - 1)} H1Z"`;
      fold = `<path d="M${num(w - 23)} 1 V23 H${num(w - 1)}" fill="none" stroke="${palette.border}"/>`;
      break;
  }
  let extras='';
  switch (node.template) {
    case 'system':
      extras=`<rect x="5" y="5" width="${num(w - 10)}" height="${num(h - 10)}" rx="9" fill="none" stroke="${palette.border}" opacity=".65"/>`;
      break;
    case 'component':
      extras=`<path d="M${num(w - 22)} 18h12v8h-12ZM${num(w - 22)} 31h12v8h-12Z" fill="${palette.card}"${fillOpacity} stroke="${accent}"/>`;
      break;
    case 'queue':
      extras=`<path d="M${num(w - 17)} 14V${num(h - 14)}M${num(w - 12)} 14V${num(h - 14)}" stroke="${accent}" opacity=".35"/>`;
      break;
    case 'node':
      extras=`<circle cx="${num(w - 18)}" cy="22" r="3" fill="${accent}"/>`;
      break;
  }
  const fonts=node.textStyle;
  const image=background(shape(''));
  const badge=node.badgeLines.length?`<text data-node-badge="true" x="${num(fonts.badgeX)}" y="${num(fonts.badgeY)}" fill="${accent}" font-size="${num(fonts.badge)}" font-weight="650"><title>${escape(node.badgeText)}</title>${node.badgeLines.map(line=>`<tspan x="${num(fonts.badgeX)}" dy="0">${escape(line)}</tspan>`).join('')}</text>`:'';
  return `<g class="arch-node" ${attrs} tabindex="0" role="group" aria-label="${escape(`${node.title}, ${node.type}`)}">${title}
    <g filter="url(#${prefix}-shadow)">${shape(` fill="${palette.card}"${fillOpacity} stroke="${palette.border}"`)}${image?'':fold}</g>${image}${image?fold:''}${extras}
    ${node.showIcon!==false?`<rect x="${num(iconBox.x)}" y="${num(iconBox.y)}" width="27" height="27" rx="7" fill="${accent}" opacity=".1"/>`: ""}
    <g color="${accent}">${nodeIcon}</g>
    ${badge}
    ${node.titleLines.length?linesMarkup(node.titleLines, 20, fonts.titleY, fonts.title, palette.text, 650, fonts.titleLeading):""}
    ${node.descLines.length?linesMarkup(node.descLines, 20, fonts.descriptionY, fonts.description, palette.muted, 400, fonts.descriptionLeading):""}
    ${node.technologyLines.length?linesMarkup(node.technologyLines, 20, fonts.technologyY, fonts.technology, accent, 500, fonts.technologyLeading):""}
    ${propertyMarkup()}${outline}
  </g>`;
}

export function toSVG(graph,options={}) {return validationMarkersSVG(renderSVG(graph,options),graph);}
function renderSVG(graph, options = {}) {
  const theme = options.theme ?? graph.view.theme;
  if (!['light', 'dark'].includes(theme)) throw new ArchError('theme must be light or dark');
  const prefix = options.idPrefix ?? `arch-${++serial}`;
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(prefix)) throw new ArchError('Invalid idPrefix');
  if (graph.kind==='meta') return metaSVG(graph,{theme,idPrefix:prefix});
  if (graph.view.diagram && !['connected','tree'].includes(graph.view.diagram.type)) return toDiagramSVG(graph, { theme, idPrefix: prefix });
  const palette = theme === 'dark'
    ? { dark: true, bg: '#111827', card: '#1e293b', package: '#162032', border: '#3b4960', text: '#f1f5f9', muted: '#a4b2c7', edge: '#9caac0' }
    : { bg: '#fafbfe', card: '#ffffff', package: '#f0f3fa', border: '#d8dfec', text: '#1e293b', muted: '#738198', edge: '#94a3b8' };
  const b = graph.bounds;
  const canvas = viewBackground(graph.view.backgroundColor, theme);
  const embeddingGroups = (graph.embeddingGroups ?? []).slice().reverse();
  const embedFills = new Map(embeddingGroups.map(group => [group.id, group.backgroundColor]));
  const nodeById = new Map(graph.nodes.map(node => [node.id, node])), backdrops = new Map();
  const backdropFor = node => {
    if (backdrops.has(node.id)) return backdrops.get(node.id);
    const parent = nodeById.get(node.parent);
    const color = parent ? composite(parent.backgroundColor ?? palette.package, backdropFor(parent), parent.opacity ?? (parent.backgroundColor ? DEFAULT_BACKGROUND_OPACITY : 1)) : embedFills.get(node.treeGroup) ?? canvas.backdrop;
    backdrops.set(node.id, color); return color;
  };
  const markersFor = (id,color) => `
    <marker id="${id}-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="m1 1 8 4-8 4" fill="none" stroke="${color}" stroke-width="1.5"/></marker>
    <marker id="${id}-triangle" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1 11 6 1 11Z" fill="${palette.bg}" stroke="${color}"/></marker>
    <marker id="${id}-filled-arrow" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1 11 6 1 11Z" fill="${color}"/></marker>
    <marker id="${id}-diamond" viewBox="0 0 14 10" refX="1" refY="5" markerWidth="10" markerHeight="8" orient="auto"><path d="m1 5 6-4 6 4-6 4Z" fill="${color}"/></marker>
    <marker id="${id}-open-diamond" viewBox="0 0 14 10" refX="1" refY="5" markerWidth="10" markerHeight="8" orient="auto"><path d="m1 5 6-4 6 4-6 4Z" fill="${palette.bg}" stroke="${color}"/></marker>
    <marker id="${id}-dot" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="7" markerHeight="7" orient="auto"><circle cx="5" cy="5" r="3.5" fill="${color}"/></marker>`;
  const definitions = `<defs>
    ${cardShadowFilter(`${prefix}-shadow`)}
    ${markersFor(prefix,palette.edge)}
  </defs>`;
  const coloredMarkers=new Map();
  const marker=(kind,color)=>{
    if(!color||color===palette.edge)return `${prefix}-${kind}`;
    if(!coloredMarkers.has(color)) {
      const id=`${prefix}-route-color-${coloredMarkers.size+1}`;
      coloredMarkers.set(color,{id,markup:markersFor(id,color)});
    }
    return `${coloredMarkers.get(color).id}-${kind}`;
  };
  const dashAttribute=(edge,reference=false)=>{
    const pattern=effectiveDasharray(edge,reference);
    return pattern.length?` stroke-dasharray="${pattern.join(' ')}"`:edge.dasharray!==undefined?' stroke-dasharray="none"':'';
  };
  const traced=new Map();
  const trace=d=>{
    if (!traced.has(d)) traced.set(d,traceLinearPath(d));
    return traced.get(d);
  };
  const bridges=crossingBridges(graph,trace);
  const pathFor=edge=>bridges.get(edge)?.d??edge.drawD??edge.d;
  const stroke=edge=>edge.treeConflict?conflictInk(palette.dark):edge.color??palette.edge;
  const overlaps=dashedOverlaps([...(graph.sharedPaths??[]),...graph.edges],stroke,pathFor,trace,bridges);
  const maskDefinitions=[];
  const startMarkers={composition:'diamond',aggregation:'open-diamond',assignment:'dot'};
  const endMarkers={association:null,composition:null,aggregation:null,'archimate-access':null,realization:'triangle',generalization:'triangle',
    assignment:'filled-arrow',triggering:'filled-arrow',transfer:'filled-arrow'};
  const edgePath = edge => {
    const access=edge.style==='archimate-access'?edge.attributes?.accessType:undefined;
    const startKind=edge.direction==='both'||access==='read'||access==='readWrite'?'arrow':startMarkers[edge.style];
    const endKind=edge.direction==='both'||(edge.style==='association'&&edge.attributes?.directed===true)
      ||access==='write'||access==='readWrite'||!Object.hasOwn(endMarkers,edge.style)?'arrow':endMarkers[edge.style];
    const color=stroke(edge);
    const start=startKind?` marker-start="url(#${marker(startKind,color)})"`:'';
    const end=endKind?` marker-end="url(#${marker(endKind,color)})"`:'';
    const markers=`${edge.drawStart===false?'':start}${edge.drawEnd===false?'':end}`;
    const d=pathFor(edge), path=`<path d="${escape(d)}" fill="none"`, width=Math.max(edge.width??1.5,edge.treeConflict?2.5:0);
    const line=`${path} stroke="${color}" stroke-width="${num(width)}" stroke-linejoin="round"${dashAttribute(edge)}`;
    const covered=overlaps.get(edge);
    if (!covered) return `${line}${markers}/>`;
    const id=`${prefix}-route-mask-${maskDefinitions.length+1}`;
    // Restrict the luminance mask to the route's extent, including the arc
    // clearance. Keep arrowheads on an unmasked copy of the path.
    const points=edge.points??trace(d).spans.flatMap(({a,b})=>[a,b]);
    const padding=Math.max(48,width*12);
    let left=Infinity, top=Infinity, right=-Infinity, bottom=-Infinity;
    for (const {x,y} of points) {
      left=Math.min(left,x); top=Math.min(top,y); right=Math.max(right,x); bottom=Math.max(bottom,y);
    }
    const region=`x="${num(left-padding)}" y="${num(top-padding)}" width="${num(right-left+2*padding)}" height="${num(bottom-top+2*padding)}"`;
    maskDefinitions.push(`<mask id="${id}" maskUnits="userSpaceOnUse" mask-type="luminance" ${region}><rect ${region} fill="white"/><path d="${covered.join(' ')}" fill="none" stroke="black" stroke-width="${num(width+1)}" stroke-linecap="butt"/></mask>`);
    return `${line} mask="url(#${id})"/>${markers?`${path} stroke="none" stroke-width="${num(width)}"${markers}/>`:''}`;
  };
  const sharedPaths=(graph.sharedPaths??[]).map(edge=>`<g class="arch-shared-path" data-shared-path="${escape(edge.id)}" data-shared-part="${edge.part}" data-shared-for="${escape(edge.edgeIds.join(' '))}" data-types="${escape(edge.types.join(' '))}"><title>${escape(edge.edgeIds.join(', '))}</title>${edgePath(edge)}</g>`).join('');
  const edgePaths = sharedPaths+graph.edges.map(edge => `<g class="arch-edge" data-edge="${escape(edge.id)}"${edge.treeConflict?' data-tree-conflict="parent-link"':''}${edge.modelId ? ` data-model-id="${escape(edge.modelId)}"` : ''} data-type="${escape(edge.type)}" data-style="${edge.style}"><title>${escape(edge.labelText || edge.title || edge.type)}</title>${edgePath(edge)}</g>`).join('');
  const edgeLabels = graph.edges.filter(e => e.labelLines.length || e.labelIcon).map(edge => {
    const {x, y} = edge.label, offset = edge.labelTextOffset ?? {x: 0, y: 0};
    let icon = '';
    if (edge.labelIcon) {
      const box = edge.labelIconBox, shape = getIcon(edge.labelIcon, edge.labelIconLoc), scale = box.size / Math.max(shape.width, shape.height);
      const ix = x + box.x + (box.size - shape.width * scale) / 2, iy = y + box.y + (box.size - shape.height * scale) / 2;
      icon = `<g class="arch-edge-label-icon" aria-hidden="true" color="${palette.muted}">${iconMarkup(shape,edge.labelIcon,ix,iy,box.size,`${prefix}-edge-${edge.id}-icon`)}</g>`;
    }
    const position = edge.labelIcon ? ` data-icon-position="${edge.labelIconPosition}" aria-label="${escape(edge.labelText || edge.title || edge.type)}"` : '';
    const text = edge.labelLines.length ? linesMarkup(edge.labelLines,x+offset.x,y+offset.y-(edge.labelLines.length-1)*7.5+3.5,11,palette.muted,450,15,'middle') : '';
    return `<g class="arch-edge-label" data-label-for="${escape(edge.id)}"${position}><rect x="${num(x-edge.labelWidth/2)}" y="${num(y-edge.labelHeight/2)}" width="${num(edge.labelWidth)}" height="${num(edge.labelHeight)}" rx="5" fill="${palette.bg}" stroke="${palette.border}" stroke-width=".6"/>${icon}${text}</g>`;
  }).join('');
  const referenceConnectors = (graph.referenceNodes ?? []).map(occurrence => {
    const d = occurrence.d ?? occurrence.points.map((p,i) => `${i ? 'L' : 'M'} ${num(p.x)} ${num(p.y)}`).join(' ');
    const label=occurrence.connectorLabel;
    const caption=label?`<g class="arch-reference-label" data-reference-for="${escape(occurrence.edgeId)}" data-reference-node="${escape(occurrence.nodeId)}"><rect x="${num(label.x-label.width/2)}" y="${num(label.y-label.height/2)}" width="${num(label.width)}" height="${num(label.height)}" rx="5" fill="${palette.bg}" stroke="${palette.border}" stroke-width=".6"/>${linesMarkup(label.lines,label.x,label.y-(label.lines.length-1)*7.5+3.5,11,palette.muted,450,15,'middle')}</g>`:'';
    return `<path class="arch-reference-connector" data-reference-for="${escape(occurrence.edgeId)}" data-reference-node="${escape(occurrence.nodeId)}" d="${escape(d)}" fill="none" stroke="${occurrence.color??palette.edge}" stroke-width="${num(occurrence.width??1.5)}" stroke-linejoin="round"${dashAttribute(occurrence,true)} marker-end="url(#${marker('arrow',occurrence.color)})"/>${caption}`;
  }).join('');
  const renderedCards=new Set();
  const referenceCards = (graph.referenceNodes ?? []).filter(occurrence => {
    if(occurrence.explicit||renderedCards.has(occurrence.node))return false;
    renderedCards.add(occurrence.node);return true;
  }).map((occurrence,index) => {
    const card=occurrence.node,identity=card.referenceIdentityLines??[];
    const footer=identity.length?`<g data-reference-id="${escape(occurrence.nodeId)}"><rect x="${num(card.x)}" y="${num(card.y+card.referenceContentHeight)}" width="${num(card.width)}" height="${num(card.height-card.referenceContentHeight)}" rx="4" fill="${palette.bg}" stroke="${palette.border}"/>${linesMarkup(identity,card.x+10,card.y+card.referenceContentHeight+16,11,palette.text,500,16)}</g>`:'';
    return `<g class="arch-edge-reference" data-reference-for="${escape(occurrence.edgeIds.join(' '))}" data-reference-node="${escape(occurrence.nodeId)}" data-reference-attribute="${escape(occurrence.attribute)}">${nodeMarkup({...card,height:card.referenceContentHeight??card.height},palette,prefix,palette.bg,`${prefix}-reference-${index}`)}${footer}</g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" id="${prefix}-diagram" data-arch-svg="${theme}"${graph.tree?' data-diagram="tree"':''} role="img" aria-labelledby="${prefix}-title ${prefix}-desc" viewBox="${num(b.x)} ${num(b.y)} ${num(b.width)} ${num(b.height)}" width="${num(b.width)}" height="${num(b.height)}" style="max-width:100%;height:auto;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;background:${canvas.color};color:${palette.text}">
    <title id="${prefix}-title">${escape(graph.title)} — ${escape(graph.view.title)}</title>
    <desc id="${prefix}-desc">${escape(graph.description || `${graph.nodes.length} architecture elements, ${graph.edges.length} relationships`)}</desc>
    ${definitions.replace('</defs>',[...coloredMarkers.values()].map(m=>m.markup).join('')+maskDefinitions.join('')+'</defs>')}<style>#${prefix}-diagram .arch-node{outline:none}#${prefix}-diagram .arch-node:focus>g:first-of-type{filter:none}#${prefix}-diagram .arch-node:focus{outline:2px solid #818cf8;outline-offset:5px;border-radius:12px}</style>
    <rect x="${num(b.x)}" y="${num(b.y)}" width="${num(b.width)}" height="${num(b.height)}" fill="${canvas.fill}"/>
    ${backgroundImageMarkup(graph.view.backgroundImage, b, 'view')}
    ${embeddingGroups.map(({id, bounds, backgroundImage}) => {
      const fill = embedFills.get(id);
      const paint = fill ? `<rect data-embed-background="${escape(id)}" x="${num(bounds.x)}" y="${num(bounds.y)}" width="${num(bounds.width)}" height="${num(bounds.height)}" fill="${fill}"/>` : '';
      return paint + backgroundImageMarkup(backgroundImage,bounds,'embed');
    }).join('')}
    ${graph.nodes.filter(n => n.container).map(n => nodeMarkup(n, palette, prefix, backdropFor(n))).join('')}
    ${(graph.embeddingGroups??[]).filter(g=>g.frame).map(g=>`<g data-embed="${escape(g.id)}"><rect x="${num(g.bounds.x)}" y="${num(g.bounds.y)}" width="${num(g.bounds.width)}" height="${num(g.bounds.height)}" rx="8" fill="none" stroke="${palette.edge}"/><text x="${num(g.bounds.x+12)}" y="${num(g.bounds.y+22)}" fill="${palette.muted}" font-size="13">${escape(singleLine(g.title,Math.max(20,g.bounds.width-24),13))}</text><title>${escape(g.title)}</title></g>`).join('')}${edgePaths}${referenceConnectors}${graph.nodes.filter(n => !n.container && !n.referenceOnly).map(n => nodeMarkup(n, palette, prefix, backdropFor(n))).join('')}${referenceCards}${edgeLabels}
  </svg>`;
}
