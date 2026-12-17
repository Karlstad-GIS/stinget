import { params } from './state.js';
import { getSettings } from './settings.js';
import { applyBranding } from './chrome.js';
import { syncNavPlacement } from './nav.js';

const MACROS = ['page-cockpit', 'page-classic', 'page-bento-macro', 'page-3col'];
let controlsBound = false;

function applyMacroLayout(name) {
  document.body.classList.remove(...MACROS);
  if (name && name !== 'page-classic') document.body.classList.add(name);
  syncNavPlacement();
}

export function applyLayout(mode) {
  document.body.setAttribute('data-layout', mode);
  const text = document.getElementById('layout-toggle-text');
  const icon = document.querySelector('#layout-toggle i');
  const tabs = mode === 'tabs';
  if (text) text.textContent = tabs ? 'Lista' : 'Flikar';
  if (icon) icon.className = tabs ? 'fa-solid fa-list-ul' : 'fa-solid fa-table-columns';

  const sections = document.querySelectorAll('.section');
  if (tabs) {
    sections.forEach(s => s.classList.remove('is-tab-active'));
    document.querySelectorAll('.section-nav button').forEach(b => b.classList.remove('active'));
    sections[0]?.classList.add('is-tab-active');
    if (sections[0]) sections[0].open = true;
    document.querySelector('.section-nav button')?.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'instant' });
  } else {
    sections.forEach(s => { s.open = true; });
  }
}

export function applyTemplateDefaults(tpl) {
  applyMacroLayout('page-cockpit');
  window.reportDisposition = 'default';
  applyBranding(tpl);
}

export function initLayoutControls() {
  if (controlsBound) return;
  controlsBound = true;
  document.getElementById('layout-toggle')?.addEventListener('click', () => {
    applyLayout(document.body.getAttribute('data-layout') === 'tabs' ? 'list' : 'tabs');
  });
}

export const startView = (tpl) => params.get('layout') || getSettings(tpl).startView;
