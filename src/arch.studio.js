import { ArchError, errorDiagnostic } from './errors.js';
import { escape } from './svg-values.js';
import { createRuntime } from './runtime.js';
import { helpContent, helpLineStyles, layoutHelp, helpSVG } from './help.js';
import { attachHelpNavigation, attachDiagnosticHelp } from './help-navigation.js';
import { attachDraftDetails, rememberDraftDetails } from './draft-details.js';
import { prepareArchitecture } from './architecture-report.js';
import { dashboardStyle } from './dashboard-style.js';
import { dashboardUI } from './dashboard-ui.js';
import { sourceTokenizerScript, sourceTokens } from './source-highlight.js';
import { helpDocument, parseHelpCommand, queryFor, topics } from './help-syntax.js';
import { DIAGRAMS } from './diagrams.js';
import { isJSONDocument } from './json.js';
import { registerProfile } from './profiles.js';
import { registerIconPack } from './icons.js';
import { canExportStudio, downloadFile, downloadHTML, exportRevision, htmlJSON, portableStudio, restoreStudioDependencies as restoreDependencies } from './studio-export.js';
import { diagramFile, svgImageEmbedder } from './diagram-export/index.js';
import { createImageSession } from './image-session.js';
import { preferLocalImages } from './portable-images.js';
import { attachLayoutEditor } from './layout-editor.js';
export * from './arch.js';
export { help } from './help.js';
export { inspectSource } from './source.js';
export { sourceTokens } from './source-highlight.js';
export { attachDraftDetails } from './draft-details.js';
export { attachDiagnosticHelp, attachHelpNavigation } from './help-navigation.js';
export { createDiagnosticHelpLink } from './diagnostic-help.js';
export { createImageSession };
export { addLayoutView } from './layout-edits.js';

const runtime = createRuntime({
  layoutHelp, renderHelp:helpSVG, renderDashboard, rememberDraftDetails,
  validateHelp(model, options) {
    const { profile } = helpContent(model, options);
    return { valid: true, profile: { id: profile.id, version: profile.version }, diagnostics: [] };
  },
  attachDiagram(element, graph, options, model, markup) {
    if (graph.kind === 'help') {
      attachLayoutEditor(element);
      attachHelpNavigation(element.firstElementChild, graph, options);
    }
    else {
      const needsImages = graph.view.layoutEditing || options.loadImage || options.baseURL !== undefined || element.closest('[data-arch-image-base]');
      const images = options.imageSession ?? (needsImages ? createImageSession(element,options) : undefined);
      const inspect = preview => {
        attachDiagnosticHelp(element,preview,options);
        attachDraftDetails(element.firstElementChild,preview,options);
      };
      images?.mount(element);
      inspect(graph);
      attachLayoutEditing(element,model,options,{
        original:{graph,svg:markup},
        paint:preview=>{
          images.mount(element,undefined,preview.svg);
          inspect(preview.graph);
        }
      });
    }
  },
  attachError(target, error, { theme, helpBaseURL }) {
    attachDiagnosticHelp(target, error, { theme, helpBaseURL });
  }
});
const { renderGraph } = runtime;
export const { layout, validate, renderToString, renderDiagram, renderPreview, render, renderAll, renderMarkdown } = runtime;

export function attachLayoutEditing(container, model, options, {original, ...settings} = {}) {
  attachLayoutEditor(container,model,original,{...settings,render:edited=>({...renderDiagram(edited,options),model:edited})});
}

export async function exportDiagram(sourceOrModel, format, options = {}) {
  return diagramFile(layout(sourceOrModel,options),format,renderGraph,options);
}

export function embedSVGImages(svg, options = {}) {
  return svgImageEmbedder(options)(svg);
}

export function architectureReport(sourceOrModel, options = {}) {
  const prepared = prepareArchitecture(sourceOrModel,options);
  return options.checkRendering ? dashboardPreviews(prepared,options,false) : prepared.report;
}

export function renderDashboard(target, sourceOrModel, options = {}) {
  const element = typeof target === 'string' ? globalThis.document?.querySelector(target) : target;
  if (!element?.ownerDocument || typeof element.replaceChildren !== 'function') throw new ArchError('A valid DOM target element is required');
  const prepared = prepareArchitecture(sourceOrModel,options);
  const {report,layout,profile,viewSource} = prepared;
  const document = element.ownerDocument;
  const scope = options.notesKey ?? element.closest('[data-arch-notes-key]')?.getAttribute('data-arch-notes-key') ?? dashboardScope(element);
  const notesKey = `archjs:notes:v1:${JSON.stringify([document.location?.pathname,scope])}`;
  const page = element.ownerDocument.createElement('div');
  const images = options.imageSession ?? createImageSession(element,options);
  const exportOptions = (view, notes) => ({...options,view,notes,notesKey:scope});
  dashboardUI(page,report,{...options, notesKey, getHelp:query=>dashboardHelp(query,profile),
    onExport:options.onExport ?? ((view, notes) => images.run(async assets =>
      downloadHTML(document,report.title,await renderDashboardToPortableHTML(prepared.model,{...exportOptions(view,notes),...assets})))),
    onExportStudio:options.onExportStudio ?? (canExportStudio ? async (view, notes) => {
      const original = options.originalSource ?? editableInput(sourceOrModel);
      const html = await images.run(assets=>portableStudio(prepared,original,{...exportOptions(view,notes),...assets}));
      downloadHTML(document,report.title,html,'-studio');
    } : undefined),
    onDiagramExport:async (view,format) => downloadFile(document,await images.run(assets=>
      diagramFile(layout(view),format,renderGraph,{...options,...assets}))),
    imageSession:images,
    viewSource,sourceTokens,
    renderView:id=>renderGraph(layout(id),{theme:options.theme})});
  const css = element.ownerDocument.createElement('style');
  css.textContent = dashboardStyle;
  attachLayoutEditor(element);
  element.replaceChildren(css,page);
  return report;
}

function dashboardScope(element) {
  const path = [];
  while (element) {
    if (element.id) return [element.id,...path];
    const parent = element.parentElement;
    if (parent) path.unshift(Array.prototype.indexOf.call(parent.children,element));
    element = parent;
  }
  return path;
}

function editableInput(sourceOrModel) {
  return typeof sourceOrModel === 'string' || isJSONDocument(sourceOrModel) ? sourceOrModel : undefined;
}

export function renderStudioToHTML(sourceOrModel, options = {}) {
  return portableStudio(prepareArchitecture(sourceOrModel,options),editableInput(sourceOrModel),options);
}

export function restoreStudioDependencies(workspace) {
  restoreDependencies(workspace,registerProfile,registerIconPack);
}

export function renderDashboardToHTML(sourceOrModel, options = {}) {
  const prepared = prepareArchitecture(sourceOrModel,options);
  const report = dashboardPreviews(prepared,options,true);
  return dashboardHTML(prepared,report,options);
}

export async function renderDashboardToPortableHTML(sourceOrModel, options = {}) {
  const prepared = prepareArchitecture(sourceOrModel,options);
  const report = dashboardPreviews(prepared,options,true);
  const embedImages = svgImageEmbedder(options,true);
  await Promise.all(Object.values(report.previews).map(async preview => {
    if (preview.svg) preview.svg = await embedImages(preview.svg);
  }));
  return dashboardHTML(prepared,report,options);
}

function dashboardHTML(prepared,report,options) {
  const helpPages = exportDashboardHelp(report,prepared.profile);
  const sources = exportDashboardSources(prepared);
  const payload = htmlJSON({report,view:options.view,helpPages,sources,notes:options.notes,notesKey:options.notesKey,revision:exportRevision()});
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(report.title)}</title><style>body{margin:0}${dashboardStyle}</style><main id="architecture"></main><script type="application/json" id="model">${payload}</script><script>const data=JSON.parse(document.getElementById('model').textContent);const notesKey='archjs:snapshot-notes:v1:'+JSON.stringify([location.pathname,data.notesKey??data.report.title,data.revision]);(${dashboardUI.toString()})(document.getElementById('architecture'),data.report,{view:data.view,helpPages:data.helpPages,sources:data.sources,notes:data.notes,notesKey,sourceTokens:${sourceTokenizerScript()},preferLocalImages:${preferLocalImages.toString()}});</script></html>`;
}

function exportDashboardSources({report,viewSource}) {
  return Object.fromEntries(report.views.map(({id}) => {
    try { return [id,viewSource(id)]; }
    catch (error) {
      if (!(error instanceof ArchError)) throw error;
      return [id,{error:error.message}];
    }
  }));
}

function dashboardHelp(query,profile) {
  const model = {...helpDocument(parseHelpCommand(`@help ${query}`)),profile};
  const {title,sections} = helpContent(model);
  return {title,sections:sections.map(section => {
    if (section.format) return section;
    const lineStyles = helpLineStyles(section);
    return lineStyles.some(Boolean) ? {...section,lineStyles} : section;
  })};
}

function exportDashboardHelp(report,profile) {
  const diagrams = [...DIAGRAMS,...Object.keys(profile?.diagrams ?? {})];
  const queries = new Set(['',...Object.keys(topics),...diagrams.map(type=>queryFor('diagrams',type))]);
  for (const view of report.views) if (view.viewpoint) queries.add(queryFor('viewpoints','.',view.viewpoint));
  for (const element of report.elements) if (element.type) queries.add(queryFor('types','.',element.type));
  for (const relation of report.relationships) if (relation.type) queries.add(queryFor('relations','.',relation.type));
  for (const issue of report.diagnostics) if (issue.help) queries.add(issue.help.replace(/^@help\s*/,''));
  const pages = {};
  for (const query of queries) {
    try { pages[query] = dashboardHelp(query,profile); }
    catch (error) {
      if (!(error instanceof ArchError)) throw error;
    }
  }
  return pages;
}

function dashboardPreviews({report,layout},options,includeSVG) {
  const previews = [];
  for (const view of report.views) {
    let result;
    try {
      const svg = renderGraph(layout(view.id),{idPrefix:'dashboard-'+view.id,theme:options.theme});
      result = {svg};
    } catch (error) {
      if (!(error instanceof ArchError)) throw error;
      result = {error:error.message};
      if (!view.error) report.diagnostics.push({...errorDiagnostic(error),viewId:view.id});
      view.error = error.message;
    }
    if (includeSVG) previews.push([view.id,result]);
  }
  if (includeSVG) report.previews = Object.fromEntries(previews);
  return report;
}
