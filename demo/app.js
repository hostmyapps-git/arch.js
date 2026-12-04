/* global arch, ARCH_EXAMPLES, ARCH_ICON_PACKS */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const source = $('source'), diagram = $('diagram'), canvas = $('canvas');
  const exportMenu = $('studio-export'), exportButtons = [...exportMenu.querySelectorAll('[data-studio-export]')];
  const studioBody = $('studio-body'), editorPanel = $('source-panel'), previewPanel = $('preview-panel');
  const divider = $('studio-divider'), paneButtons = [...document.querySelectorAll('[data-studio-pane]')];
  const stackedPanes = matchMedia('(max-width:620px)');
  const workspace = window.ARCH_STUDIO_WORKSPACE;
  const waitForIconCatalogue = Symbol();
  let iconCatalogue, iconCatalogueFailed = false;
  const html = text => text.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const configuredViews = '@configured';
  const metaView = '@meta';
  let metaResult, helpSession, helpSessionSerial=0;
  const sourceIsJSON = () => /^[\s\uFEFF]*[\[{]/.test(source.value);
  let viewOverride = false;
  let configuredDashboardShown = false;
  let currentExample, model, visibleModel, viewId, theme, profileOverride, zoom = 1, bounds, debounce, toastTimeout, lastSvg;
  const drafts = new Map();
  const documents = new Map();
  const imageSessions = new WeakMap();
  const imageSession = () => {
    if (!imageSessions.has(currentExample)) imageSessions.set(currentExample,arch.createImageSession(studioBody));
    return imageSessions.get(currentExample);
  };
  let openedFileCount = 0;
  const notesByExample = new Map(workspace?.notes ? [['workspace',workspace.notes]] : []);
  const highlightMarkup = (text, format) => arch.sourceTokens(text, format).map(token =>
    token.kind === 'plain' ? html(token.text) : `<span class="token-${token.kind}">${html(token.text)}</span>`).join('');
  function highlight() {
    $('source-extension').textContent = sourceIsJSON() ? '.json' : '.arch';
    $('source-format').textContent = sourceIsJSON() ? 'json' : 'arch';
    $('highlight').innerHTML = highlightMarkup(source.value, sourceIsJSON() ? 'json' : 'dsl') + '\n';
    $('line-numbers').textContent = Array.from({length: source.value.split('\n').length}, (_, i) => i + 1).join('\n');
    syncScroll(); updateCursor();
  }
  function syncScroll() {
    $('highlight').scrollTop = source.scrollTop; $('highlight').scrollLeft = source.scrollLeft;
    $('line-numbers').scrollTop = source.scrollTop;
  }
  function updateCursor() {
    const before = source.value.slice(0, source.selectionStart).split('\n');
    $('cursor-position').textContent = `Ln ${before.length}, Col ${before.at(-1).length + 1}`;
  }
  function setZoom(value) {
    zoom = Math.min(2.5, Math.max(.1, value));
    const svg = diagram.querySelector('svg');
    if (svg && bounds) { svg.style.width = `${bounds.width * zoom}px`; svg.style.height = `${bounds.height * zoom}px`; }
    $('fit').textContent = `${Math.round(zoom * 100)}%`;
  }
  function fit() {
    if (bounds && canvas.clientWidth && canvas.clientHeight) setZoom(Math.min(1, (canvas.clientWidth - 40) / bounds.width,
      model?.kind === 'help' || diagram.querySelector('svg[data-arch-views],svg[data-arch-meta]') ? 1 : (canvas.clientHeight - 40) / bounds.height));
  }
  function paneGeometry() {
    const dimension = stackedPanes.matches ? 'height' : 'width';
    const total = studioBody.getBoundingClientRect()[dimension];
    const available = total - divider.getBoundingClientRect()[dimension];
    const style = getComputedStyle(studioBody);
    return {dimension,total,available,size:editorPanel.getBoundingClientRect()[dimension],
      min:Number.parseFloat(style.getPropertyValue('--editor-min')),
      max:available - Number.parseFloat(style.getPropertyValue('--preview-min'))};
  }
  function updateDivider() {
    divider.setAttribute('aria-orientation',stackedPanes.matches ? 'horizontal' : 'vertical');
    if (divider.hidden) return;
    const {size,available,min,max} = paneGeometry();
    if (available<=0) return;
    const percent = pixels => Math.round(100 * pixels / available);
    divider.setAttribute('aria-valuemin',percent(min));
    divider.setAttribute('aria-valuemax',percent(max));
    divider.setAttribute('aria-valuenow',percent(size));
    divider.setAttribute('aria-valuetext',`Editor ${percent(size)}%, preview ${100 - percent(size)}%`);
  }
  function splitPanes(size, {dimension,total,min,max} = paneGeometry()) {
    if (total<=0) return;
    const percent = 100 * Math.max(min,Math.min(max,size)) / total;
    studioBody.style.setProperty(`--editor-${dimension}`,`${percent}%`);
    updateDivider();
  }
  function showPanes(mode) {
    studioBody.dataset.pane = mode;
    editorPanel.hidden = mode==='preview';
    previewPanel.hidden = mode==='editor';
    divider.hidden = mode!=='both';
    for (const button of paneButtons) button.setAttribute('aria-pressed',String(button.dataset.studioPane===mode));
    updateDivider();
  }
  for (const button of paneButtons) button.addEventListener('click',() => showPanes(button.dataset.studioPane));
  let paneDrag;
  const pointerPosition = event => stackedPanes.matches ? event.clientY : event.clientX;
  divider.addEventListener('pointerdown',event => {
    if (event.button!==0 || paneDrag) return;
    paneDrag = {id:event.pointerId,start:pointerPosition(event),size:paneGeometry().size};
    divider.setPointerCapture(event.pointerId);
    divider.setAttribute('data-dragging','');
    divider.focus({preventScroll:true});
    event.preventDefault();
  });
  divider.addEventListener('pointermove',event => {
    if (paneDrag?.id===event.pointerId) splitPanes(paneDrag.size + pointerPosition(event) - paneDrag.start);
  });
  divider.addEventListener('lostpointercapture',() => {
    paneDrag = undefined;
    divider.removeAttribute('data-dragging');
  });
  divider.addEventListener('keydown',event => {
    const geometry = paneGeometry();
    const [backward,forward] = stackedPanes.matches ? ['ArrowUp','ArrowDown'] : ['ArrowLeft','ArrowRight'];
    const step = event.shiftKey ? 48 : 16;
    const positions = {[backward]:geometry.size-step,[forward]:geometry.size+step,Home:geometry.min,End:geometry.max};
    if (!Object.hasOwn(positions,event.key)) return;
    event.preventDefault();
    splitPanes(positions[event.key],geometry);
  });
  divider.addEventListener('dblclick',() => {
    studioBody.style.removeProperty(stackedPanes.matches ? '--editor-height' : '--editor-width');
    updateDivider();
  });
  new ResizeObserver(updateDivider).observe(studioBody);
  function updateViews() {
    const views = viewId===metaView && metaResult?.views ? metaResult.views : model?.views ?? [];
    const configured = viewId===metaView ? metaResult?.configuredViews : model?.config?.views;
    const kind = viewId===metaView ? metaResult?.kind : model?.kind;
    const options = views.map(view => {
      const option = document.createElement('option'); option.value = view.id; option.textContent = view.title; return option;
    });
    if (kind !== 'help' && configured !== undefined) {
      const option = document.createElement('option'); option.value = configuredViews; option.textContent = 'Configured views'; options.unshift(option);
    }
    const meta = document.createElement('option'); meta.value = metaView;
    meta.textContent = sourceIsJSON() ? 'Meta view · DSL' : 'Meta view · JSON'; options.push(meta);
    $('view-select').replaceChildren(...options);
    $('view-select').value = viewId;
  }
  function renderMeta() {
    metaResult = arch.inspectSource(source.value, profileOverride ? {profile: profileOverride} : {});
    canvas.hidden = true; $('source-meta').hidden = false; $('error').hidden = true;
    $('toggle-theme').disabled = $('zoom-in').disabled = $('zoom-out').disabled = $('fit').disabled = true;
    $('export-svg').disabled = true;
    exportButtons.forEach(button => { button.disabled = true; });
    $('meta-title').textContent = `${metaResult.sourceFormat.toUpperCase()} → ${metaResult.targetFormat.toUpperCase()}`;
    if(metaResult.title)$('model-title').textContent=metaResult.title;
    $('profile-info').textContent=metaResult.profile?`${metaResult.profile.id} · ${metaResult.profile.version}`:'Source inspection';
    if (metaResult.output === null) $('meta-output').textContent = 'Correct the syntax to see the translation.';
    else $('meta-output').innerHTML = highlightMarkup(metaResult.output, metaResult.targetFormat);
    $('meta-copy').disabled = $('meta-download').disabled = metaResult.output === null;
    $('meta-download').textContent = `Download ${metaResult.targetFormat.toUpperCase()}`;
    $('meta-diagnostics').replaceChildren();
    const helpOptions = {format:metaResult.sourceFormat, theme, helpBaseURL:location.href};
    arch.attachDiagnosticHelp($('meta-diagnostics'), metaResult, helpOptions);
    const sourceLines = source.value.split('\n');
    for (const diagnostic of metaResult.diagnostics.slice(0, 12)) {
      const card = document.createElement('article'); card.className = 'meta-diagnostic';
      const message = document.createElement('strong'); message.textContent = diagnostic.message; card.append(message);
      const help = arch.createDiagnosticHelpLink(document, diagnostic, helpOptions);
      help.classList.add('diagnostic-help');
      card.append(help);
      if (diagnostic.path) {const path = document.createElement('code'); path.className = 'meta-path'; path.textContent = diagnostic.path; card.append(path);}
      if (diagnostic.line) {
        const jump = document.createElement('button'); jump.textContent = `Line ${diagnostic.line}, column ${diagnostic.column ?? 1}`;
        jump.addEventListener('click', () => {
          const line = Math.max(0, Math.min(sourceLines.length - 1, diagnostic.line - 1));
          const at = sourceLines.slice(0, line).reduce((n, text) => n + text.length + 1, 0) + Math.min(sourceLines[line].length, Math.max(0,(diagnostic.column??1)-1));
          source.focus(); source.setSelectionRange(at, Math.min(source.value.length,at+1));
          source.scrollTop = Math.max(0,(line-3)*parseFloat(getComputedStyle(source).lineHeight));syncScroll();updateCursor();
        });card.append(jump);
        const excerpt = document.createElement('pre'); excerpt.className = 'meta-excerpt';
        for(let i=Math.max(0,diagnostic.line-2);i<Math.min(sourceLines.length,diagnostic.line+1);i++) {
          const row = document.createElement('span'), number = document.createElement('span');
          number.className = 'meta-line-number'; number.textContent = i + 1; number.setAttribute('aria-hidden','true');
          row.className = 'meta-excerpt-line'; row.append(number);
          const content = sourceLines[i];
          if (i + 1 === diagnostic.line) {
            row.classList.add('meta-error-line');
            const column = Math.min(content.length, Math.max(0, (diagnostic.column ?? 1) - 1));
            const mark = document.createElement('mark');
            mark.textContent = content[column] ?? ' ';
            row.append(content.slice(0,column), mark, content.slice(column+1));
          } else row.append(content);
          excerpt.append(row);
        }
        card.append(excerpt);
      }
      const list = document.createElement('ul');list.className='meta-candidates';
      for (const candidate of diagnostic.candidates) {
        const item = document.createElement('li'), label = document.createElement('span'), example = document.createElement('code');
        label.textContent = candidate.label; example.innerHTML = highlightMarkup(candidate.example, metaResult.sourceFormat); item.append(label,example);
        if(candidate.detail){const detail=document.createElement('small');detail.textContent=candidate.detail;item.append(detail);}
        list.append(item);
      }
      if (list.childElementCount) {
        const heading = document.createElement('h3'); heading.textContent = 'Correction candidates';
        card.append(heading,list);
      }
      $('meta-diagnostics').append(card);
    }
    if(metaResult.diagnostics.length>12){const more=document.createElement('p');more.textContent=`${metaResult.diagnostics.length-12} additional diagnostics. Correct the displayed issues and render again.`;$('meta-diagnostics').append(more);}
    $('render-status').textContent = metaResult.valid ? 'Source translation ready' : `${metaResult.diagnostics.length} source issue${metaResult.diagnostics.length===1?'':'s'} · review correction candidates`;
    $('view-title').textContent = 'Meta view · Source translation';
    $('element-count').textContent = metaResult.output ? `${metaResult.output.split('\n').length-1} translated lines` : 'Source needs correction';
    $('preview-kind').textContent = 'SOURCE';
    if(metaResult.valid)source.removeAttribute('aria-invalid');else source.setAttribute('aria-invalid','true');
    updateViews();
  }
  const helpLocation = page => {
    const url=new URL(location.href);
    url.searchParams.set('help',page.query);
    return url;
  };
  const helpHistoryState = (page,position) => ({
    studioHelp:helpSession.id, topic:page.topic, parameters:page.parameters, position
  });
  function syncHelpHistory(page, previous, action) {
    if (action !== 'follow') {
      if (history.state?.studioHelp===helpSession.id) history.go(action==='back'?-1:1);
      return;
    }
    if (history.state?.studioHelp===helpSession.id) {
      helpSession.trail.length=history.state.position+1;
    } else {
      helpSession.trail=[previous.query];
      history.replaceState(helpHistoryState(previous,0),'',helpLocation(previous));
    }
    const position=helpSession.trail.length;
    helpSession.trail.push(page.query);
    history.pushState(helpHistoryState(page,position),'',helpLocation(page));
  }
  window.addEventListener('popstate', ({state}) => {
    if (!helpSession || state?.studioHelp!==helpSession.id || source.value!==helpSession.source) return;
    const {trail}=helpSession, position=state.position;
    helpSession.graph={...state,history:{back:trail.slice(0,position),forward:trail.slice(position+1).reverse()}};
    render(true);
    canvas.scrollTo({top:0,left:0});
  });
  function render(resetFit = false) {
    clearTimeout(debounce);
    if(viewId===metaView){arch.attachLayoutEditing(diagram);renderMeta();return;}
    canvas.hidden = false; $('source-meta').hidden = true;
    $('preview-kind').textContent = 'INLINE SVG';
    $('toggle-theme').disabled = $('zoom-in').disabled = $('zoom-out').disabled = $('fit').disabled = false;
    const started = performance.now();
    try {
      let active, explicit, selected;
      const options = {theme, helpBaseURL:location.href,...(profileOverride ? {profile:profileOverride} : {})};
      const { model:next,graph,svg } = arch.renderPreview(source.value,options,parsed=>{
        if (parsed.kind==='help' && !window.ARCH_ICON_PACKS && !iconCatalogueFailed) throw waitForIconCatalogue;
        if (parsed.kind!=='help' || helpSession?.source!==source.value || helpSession?.profile!==profileOverride) helpSession=undefined;
        active = helpSession ? {...parsed,help:{topic:helpSession.graph.topic,parameters:helpSession.graph.parameters}} : parsed;
        explicit = viewOverride && parsed.views.some(view => view.id === viewId);
        selected = explicit ? viewId : parsed.kind !== 'help' && parsed.config?.views !== undefined ? configuredViews : parsed.views[0].id;
        if (selected !== configuredViews) options.view = selected;
        if (active.kind==='help') options.helpHistory=helpSession?.graph.history;
        return {model:active,options};
      });
      const sourceErrors = graph.syntaxDiagnostics?.length ?? 0;
      const layoutErrors = graph.layoutDiagnostics?.length ?? 0;
      // Only commit UI state after the complete render succeeds.
      model = next; viewId = selected; viewOverride = explicit; bounds = graph.bounds; lastSvg = svg;
      visibleModel = next;
      $('profile-info').innerHTML = '<span class="live-dot"></span>';
      $('profile-info').append(document.createTextNode(`${model.profile.id} · ${model.profile.version}`));
      imageSession().mount(diagram,undefined,svg);
      if (graph.kind==='help') {
        helpSession ??= {id:++helpSessionSerial,source:source.value,profile:profileOverride};
        helpSession.graph=graph;
        arch.attachHelpNavigation(diagram.firstElementChild,graph,options,({graph:page,previous,markup,action})=>{
          helpSession.graph=page;
          bounds=page.bounds; lastSvg=markup;
          $('view-title').textContent=page.title;
          fit();
          canvas.scrollTo({top:0,left:0});
          syncHelpHistory(page,previous,action);
        });
      } else {
        arch.attachDiagnosticHelp(diagram, graph, options);
        arch.attachDraftDetails(diagram.firstElementChild, graph, options);
      }
      const originalSource=source.value, selectedExample=currentExample;
      arch.attachLayoutEditing(diagram,active,options,{
        original:{graph,svg},
        controls:$('layout-editing-controls'),
        scope:currentExample.notesKey ?? currentExample.id,
        paint:preview=>{
          visibleModel=preview.model ?? model;
          bounds=preview.graph.bounds;
          lastSvg=preview.svg;
          imageSession().mount(diagram,undefined,preview.svg);
          arch.attachDiagnosticHelp(diagram,preview.graph,options);
          arch.attachDraftDetails(diagram.firstElementChild,preview.graph,options);
          setZoom(zoom);
        },
        save:sourceIsJSON() ? undefined : alternate=>{
          if (source.value!==originalSource || currentExample!==selectedExample) {
            render(true);
            toast('Source changed. Review the layout before adding it.');
            return;
          }
          source.value=arch.addLayoutView(source.value,alternate);
          source.dispatchEvent(new Event('input'));
          viewId=alternate.id;
          viewOverride=true;
          render(true);
          toast('Added the alternate view.');
        }
      });
      updateViews();
      const view = graph.view, activeTheme = theme ?? view.theme;
      canvas.classList.toggle('dark', activeTheme === 'dark');
      $('toggle-theme').textContent = activeTheme === 'dark' ? '☀' : '☾';
      $('model-title').textContent = model.title; $('model-description').textContent = model.description || 'A readable model, rendered directly in your browser.';
      $('view-title').textContent = graph.kind==='help' ? graph.title : graph.kind === 'views' ? `${graph.layouts.length} configured views` : view.title;
      $('element-count').textContent = model.kind === 'help' ? 'Built-in language reference' : `${graph.nodes.length} elements · ${graph.edges.length} connections`;
      if (sourceErrors) {
        $('render-status').textContent = `Partial preview · ${sourceErrors} source ${sourceErrors === 1 ? 'error' : 'errors'}`;
        source.setAttribute('aria-invalid', 'true');
      } else if (layoutErrors) {
        $('render-status').textContent = `Diagnostic preview · ${layoutErrors} tree layout ${layoutErrors === 1 ? 'error' : 'errors'}`;
        source.setAttribute('aria-invalid', 'true');
      } else {
        $('render-status').innerHTML = `<span class="live-dot"></span> Rendered in ${Math.max(1, Math.round(performance.now() - started))} ms`;
        source.removeAttribute('aria-invalid');
      }
      $('error').hidden = true;
      $('export-svg').disabled = Boolean(sourceErrors);
      exportButtons.forEach(button => {
        const editableDiagram = ['drawio','vsdx','excalidraw'].includes(button.dataset.studioExport);
        button.disabled = Boolean(sourceErrors || layoutErrors && editableDiagram) || graph.kind === 'help';
      });
      if (resetFit) fit(); else setZoom(zoom);
      const wantsDashboard = next.kind !== 'help' && next.config?.presentation === 'dashboard';
      if (wantsDashboard && !configuredDashboardShown) openDashboard();
      configuredDashboardShown = wantsDashboard;
    } catch (error) {
      if (!workspace && !window.ARCH_ICON_PACKS && !iconCatalogueFailed &&
          (error===waitForIconCatalogue || error.code==='ARCH_ICON')) {
        $('render-status').textContent='Loading icon catalogue…';
        const pendingSource=source.value, pendingView=viewId;
        const retry=()=>{if (source.value===pendingSource && viewId===pendingView) render(resetFit);};
        loadIconCatalogue().then(retry,retry);
        return;
      }
      const panel = $('error');
      const helpOptions = {format:sourceIsJSON() ? 'json' : 'dsl', theme, helpBaseURL:location.href};
      panel.replaceChildren();
      for (const diagnostic of error.diagnostics?.slice(0, 8) ?? [error]) {
        const row = document.createElement('div');
        const loc = error.diagnostics && diagnostic.line ? ` (Ln ${diagnostic.line}, Col ${diagnostic.column})` : '';
        row.append(diagnostic.message + loc, ' ', arch.createDiagnosticHelpLink(document, diagnostic, helpOptions));
        panel.append(row);
      }
      arch.attachDiagnosticHelp(panel, error, helpOptions);
      panel.hidden = false;
      updateViews();
      $('render-status').textContent = 'Check your source · last valid preview retained';
      source.setAttribute('aria-invalid', 'true'); $('export-svg').disabled = true;
      exportButtons.forEach(button => { button.disabled = true; });
    }
  }
  function selectExample(example) {
    if (currentExample) drafts.set(currentExample.id, source.value);
    currentExample = example; helpSession=undefined; viewId = undefined; viewOverride = false; theme = undefined; profileOverride = undefined; $('profile-select').value = '';
    if (workspace && example.id==='workspace') {
      viewId = workspace.view;
      viewOverride = Boolean(viewId);
      theme = workspace.theme;
      profileOverride = workspace.profile;
      $('profile-select').value = profileOverride ?? '';
    }
    configuredDashboardShown = false;
    source.value = drafts.get(example.id) ?? example.source; source.scrollTop = source.scrollLeft = 0;
    source.setSelectionRange(0, 0); $('example-select').value = example.id;
    for (const button of document.querySelectorAll('.sidebar button[data-example]')) {
      const active = button.dataset.example === example.id;
      button.classList.toggle('active', active); button.setAttribute('aria-current', String(active));
    }
    if (example.notesKey) $('model-title').textContent = example.title.replace(/\.(arch|json)$/i,'');
    $('unsaved').hidden = source.value === example.source; highlight(); render(true);
    if (workspace && example.id==='workspace' && !$('architecture-dashboard').open) openDashboard();
  }
  function toast(message) {
    clearTimeout(toastTimeout); $('toast').textContent = message; $('toast').hidden = false;
    toastTimeout = setTimeout(() => $('toast').hidden = true, 2500);
  }
  function download(content, type, extension, filename) {
    const blob = new Blob([content], { type }), url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url;
    link.download = filename ?? `${(model?.title ?? 'architecture').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'architecture'}.${extension}`;
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function addDocument(example, symbol, menu, list) {
    documents.set(example.id,example);
    const option = document.createElement('option'); option.value = example.id; option.textContent = example.title;
    menu.append(option);
    const button = document.createElement('button'); button.className = 'example-button'; button.dataset.example = example.id;
    button.innerHTML = `<span class="example-symbol" aria-hidden="true">${symbol}</span><span><strong>${html(example.title)}</strong><small>${html(example.subtitle)}</small></span>`;
    button.addEventListener('click', () => selectExample(example)); list.append(button);
  }
  const examplesMenu = $('example-select');
  $('example-count').textContent = String(ARCH_EXAMPLES.length).padStart(2, '0');
  for (const [index, example] of ARCH_EXAMPLES.entries())
    addDocument(example,['◈','⇢','▥','✧','◇','▤','◎','⊙','▦','＋','?'][index] ?? '◇',examplesMenu,$('examples'));
  const openedMenu = document.createElement('optgroup');
  openedMenu.label = 'Opened files';
  const openFile = $('open-file'), fileInput = $('source-file');
  openFile.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    openFile.disabled = true;
    let text;
    try {
      text = await file.text();
    } catch {
      toast(`Could not open ${file.name}.`);
      return;
    } finally {
      openFile.disabled = false;
    }
    const opened = {
      id:`@file-${++openedFileCount}`, title:file.name, subtitle:'Local file', source:text,
      notesKey:['studio-file',file.name,file.size,file.lastModified]
    };
    if (!openedMenu.parentElement) examplesMenu.prepend(openedMenu);
    addDocument(opened,'◇',openedMenu,$('opened-files'));
    $('opened-file-list').hidden = false;
    selectExample(opened);
    if (!$('architecture-dashboard').open) source.focus();
  });
  const automatic = document.createElement('option'); automatic.value = ''; automatic.textContent = 'From document'; $('profile-select').append(automatic);
  const profileChoices = new Set(arch.getProfiles());
  if (workspace?.profile) profileChoices.add(workspace.profile);
  for (const id of profileChoices) {
    const option = document.createElement('option'); option.value = id; option.textContent = id; $('profile-select').append(option);
  }
  if (workspace) {
    document.querySelector('.icon-gallery').hidden = true;
    $('show-grid-example').hidden = true;
    for (const link of document.querySelectorAll('a[href$=".md"]')) link.hidden = true;
    document.querySelector('.brand').href = '#source';
  }
  $('profile-select').addEventListener('change', () => { profileOverride = $('profile-select').value || undefined; render(true); });
  function showIconGallery() {
    const samples = {
      bootstrap: ['person','window','database','cloud','shield-lock','diagram-3'],
      lucide: ['user','app-window','database','cloud','shield-check','network'],
      tabler: ['user','app-window','database','cloud','shield-lock','topology-star'],
    };
    for (const pack of ARCH_ICON_PACKS) {
      const card = document.createElement('article'); card.className = `iconpack-card iconpack-${pack.name}`;
      const figures = samples[pack.name].map(id => {
        const name = `${pack.name}.${id}`;
        return `<figure title="${html(name)}">${arch.renderIconToString(name, { size: 30 })}<figcaption>${html(id)}</figcaption></figure>`;
      }).join('');
      card.innerHTML = `<div class="iconpack-title"><h3>${html(pack.title)}</h3><span>${pack.count.toLocaleString('en-US')} icons</span></div><div class="iconpack-samples">${figures}</div><div class="iconpack-footer"><code>icon ${html(pack.name)}.cloud</code><a href="${html(pack.file)}" download>JSON ↓</a></div>`;
      $('iconpack-cards').append(card);
    }
    $('iconpack-summary').textContent = `${ARCH_ICON_PACKS.reduce((sum, pack) => sum + pack.count, 0).toLocaleString('en-US')} icons and aliases, available locally. Use pack.name in your model.`;
  }
  function loadIconCatalogue() {
    return iconCatalogue ??= new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='icons/iconpacks.js'; // A classic script also loads when Studio is opened via file://.
      script.onload=resolve;
      script.onerror=()=>reject(new Error('Could not load the bundled icon catalogue'));
      document.head.append(script);
    }).then(showIconGallery).catch(error=>{
      iconCatalogueFailed=true;
      $('iconpack-summary').textContent=error.message;
      throw error;
    });
  }
  $('show-icon-example').addEventListener('click', () => {
    selectExample(ARCH_EXAMPLES.find(example => example.id === 'iconpacks'));
    document.querySelector('.studio').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  });
  examplesMenu.addEventListener('change', () => selectExample(documents.get(examplesMenu.value)));
  source.addEventListener('input', () => {
    highlight(); $('unsaved').hidden = source.value === currentExample.source;
    clearTimeout(debounce); debounce = setTimeout(() => render(false), 240);
  });
  source.addEventListener('scroll', syncScroll);
  source.addEventListener('click', updateCursor); source.addEventListener('keyup', updateCursor);
  source.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') { event.preventDefault(); render(true); }
    if (event.key === 'Tab') {
      event.preventDefault(); source.setRangeText('  ', source.selectionStart, source.selectionEnd, 'end');
      source.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  $('render-button').addEventListener('click', () => render(true));
  $('view-select').addEventListener('change', () => { viewId = $('view-select').value; viewOverride = ![configuredViews,metaView].includes(viewId); theme = undefined; render(true); });
  $('meta-copy').addEventListener('click', async () => {
    if(!metaResult?.output)return;
    try {await navigator.clipboard.writeText(metaResult.output);toast('Translated source copied.');}
    catch {const range=document.createRange();range.selectNodeContents($('meta-output'));const selection=getSelection();selection.removeAllRanges();selection.addRange(range);toast('Select and copy the translated source.');}
  });
  $('meta-download').addEventListener('click', () => {
    if(metaResult?.output)download(metaResult.output,metaResult.targetFormat==='json'?'application/json;charset=utf-8':'text/plain;charset=utf-8',metaResult.targetFormat==='json'?'json':'arch');
  });
  $('toggle-theme').addEventListener('click', () => {
    if (!model) return;
    const active = theme ?? diagram.querySelector('svg').dataset.archSvg;
    theme = active === 'dark' ? 'light' : 'dark'; render(false);
  });
  $('zoom-in').addEventListener('click', () => setZoom(zoom * 1.25));
  $('zoom-out').addEventListener('click', () => setZoom(zoom / 1.25)); $('fit').addEventListener('click', fit);
  $('export-svg').addEventListener('click', async () => {
    if (!lastSvg) return;
    try {
      const svg = lastSvg;
      download(await imageSession().run(assets => arch.embedSVGImages(svg,assets)), 'image/svg+xml;charset=utf-8', 'svg');
      toast('Your SVG is ready.');
    } catch (error) { toast(error.message); }
  });
  for (const button of exportButtons) button.addEventListener('click', async () => {
    const format = button.dataset.studioExport;
    const options = {view:viewOverride ? viewId : undefined, profile:profileOverride, theme, notes:notesByExample.get(currentExample.id)};
    exportMenu.open = false;
    exportMenu.querySelector('summary').focus();
    try {
      if (format==='studio' || format==='html') {
        const renderHTML = format==='studio' ? arch.renderStudioToHTML : arch.renderDashboardToPortableHTML;
        const input = source.value;
        const content = await imageSession().run(assets => renderHTML(input,{...options,...assets}));
        download(content,'text/html;charset=utf-8',format==='studio'?'studio.html':'html');
      } else {
        const input = visibleModel;
        const file = await imageSession().run(assets => arch.exportDiagram(input,format,{...options,...assets}));
        download(file.data,file.mimeType,format,file.name);
      }
      toast('Your download is ready.');
    } catch (error) { toast(error.message); }
  });
  function openDashboard() {
    const modal = $('architecture-dashboard');
    const input = source.value;
    const id = currentExample.id;
    const settings = {view:viewOverride ? viewId : undefined, profile:profileOverride, theme};
    try {
      arch.renderDashboard($('dashboard-content'),input,{
        ...settings,
        imageSession:imageSession(),
        notesKey:currentExample.notesKey ?? (workspace && id==='workspace' ? ['portable',workspace.notesKey ?? workspace.title,workspace.revision] : ['studio',id]),
        notes:notesByExample.get(id),
        onNotes:notes => notesByExample.set(id,notes),
        onClose:() => modal.close(),
        onEditSource:view => {
          modal.close();
          if (editorPanel.hidden) showPanes('both');
          viewId = view;
          viewOverride = true;
          render(true);
          source.focus();
        },
        onSource:({line,column}) => {
          const start = input.split('\n').slice(0,line-1).reduce((length,row) => length+row.length+1,0);
          modal.close();
          if (editorPanel.hidden) showPanes('both');
          source.focus();
          source.setSelectionRange(start+Math.max(0,(column ?? 1)-1),start+Math.max(1,column ?? 1));
          source.scrollTop = (line-1)*parseFloat(getComputedStyle(source).lineHeight)-source.clientHeight/3;
          syncScroll();
          updateCursor();
        }
      });
      if (!modal.open) modal.showModal();
    } catch (error) {
      toast(error.message);
    }
  }
  $('open-dashboard').addEventListener('click', openDashboard);
  $('download-source').addEventListener('click', () => {
    const json = sourceIsJSON();
    download(source.value, json ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8', json ? 'json' : 'arch');
    toast('Your architecture source is ready.');
  });
  $('open-guide').addEventListener('click', () => $('guide').showModal()); $('close-guide').addEventListener('click', () => $('guide').close());
  $('show-grid-example').addEventListener('click', () => {
    $('guide').close();
    selectExample(ARCH_EXAMPLES.find(example => example.id === 'viewpoint-grid'));
  });
  new ResizeObserver(() => { if (bounds) fit(); }).observe(canvas);
  const helpQuery=new URL(location.href).searchParams.get('help');
  const landing=helpQuery===null ? ARCH_EXAMPLES[0] : ARCH_EXAMPLES.find(example=>example.id==='help');
  if (!workspace) {
    // Keep an off-screen gallery out of startup and early interactions.
    // The preview can request the same catalogue directly for help or icons.
    const galleryObserver=new IntersectionObserver(([entry])=>{
      if (!entry.isIntersecting) return;
      galleryObserver.disconnect();
      loadIconCatalogue().catch(()=>{});
    },{rootMargin:'240px'});
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      galleryObserver.observe(document.querySelector('.icon-gallery'));
    }));
  }
  if (helpQuery===null) {
    selectExample(landing);
  } else {
    selectExample(landing);
    source.value=`@help ${helpQuery}`;
    highlight(); render(true);
  }
})();
