import { initChrome } from './chrome.js';
import { initPrint } from './print.js';
import { applyLayout, applyTemplateDefaults, initLayoutControls, startView } from './layout.js';
import { renderFromConfig } from './renderer.js';
import { postRender, openSectionFromHash } from './nav.js';

function render(template, data) {
  const scroll = window.scrollY;
  applyTemplateDefaults(template);
  renderFromConfig(template, data);
  postRender(template, data);
  applyLayout(startView(template));
  window.scrollTo({ top: scroll, behavior: 'instant' });
}

function initStatic() {
  initChrome();
  initPrint();
  initLayoutControls();
}

export async function initDemo(name) {
  initStatic();
  if (!/^[\w-]+$/.test(name)) return;
  const res = await fetch(`./docs/examples/${name}.json`);
  if (!res.ok) throw new Error(`Hittade inte exemplet docs/examples/${name}.json`);
  const { template, data } = await res.json();
  render(template, data);
  openSectionFromHash();
}

export function initPreview() {
  document.body.classList.add('is-preview');
  initStatic();
  window.addEventListener('message', (e) => {
    if (e.origin !== window.location.origin || e.data?.type !== 'preview') return;
    render(e.data.template, e.data.data);
  });
  window.parent.postMessage({ type: 'preview-ready' }, window.location.origin);
}
