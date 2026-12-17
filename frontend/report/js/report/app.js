import { loadReport } from './main.js';
import { config } from './configService.js';
import { authenticate } from './auth.js';
import { initPreview, initDemo } from './preview.js';
import { params, state } from './state.js';
import { initChrome } from './chrome.js';
import { applyLayout, applyTemplateDefaults, initLayoutControls, startView } from './layout.js';
import { postRender, openSectionFromHash } from './nav.js';
import { initPrint } from './print.js';
import { setupReportFilter } from './filter.js';

async function initApp(token, fastighet, template) {
  state.token = token;
  state.fastighet = fastighet || params.get('fastighet') || null;
  state.entityId = state.fastighet;

  initChrome();
  initPrint();
  initLayoutControls();

  const reportParams = new URLSearchParams(params);
  if (state.fastighet && !reportParams.has('fastighet')) {
    reportParams.set('fastighet', state.fastighet);
  }
  reportParams.set('template', template || params.get('template') || 'default');
  reportParams.set('token', state.token ?? '');
  await loadReport(reportParams, { beforeRender: applyTemplateDefaults });

  const tpl = window.lastRenderedTemplate;
  if (!tpl) return;
  postRender(tpl, window.lastRenderedData);
  applyLayout(startView(tpl));
  openSectionFromHash();
  setupReportFilter();
}

initChrome();

if (params.has('preview')) initPreview();
else if (params.has('demo')) await initDemo(params.get('demo'));
else await authenticate(config, initApp);
