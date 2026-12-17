import { state } from './state.js';
import { getSettings } from './settings.js';

const $ = (id) => document.getElementById(id);
let initialized = false;

export function initChrome() {
  if (initialized) return;
  initialized = true;

  const headerBtn = $('sidebar-nav-header-btn');
  const sidebar = $('sidebar-nav-panel');
  headerBtn?.addEventListener('click', () => {
    headerBtn.setAttribute('aria-expanded', !sidebar.classList.toggle('is-collapsed'));
  });
  if (window.innerWidth <= 960) {
    sidebar?.classList.add('is-collapsed');
    headerBtn?.setAttribute('aria-expanded', 'false');
  }
}

export function applyBranding(tpl) {
  const st = getSettings(tpl);
  $('brand-title').textContent = st.brandTitle;
  $('brand-sub').textContent = st.brandSubtitle;
  document.title = st.brandTitle;
  if (st.logoUrl) {
    const img = Object.assign(document.createElement('img'), { src: st.logoUrl, alt: '', className: 'logo-img' });
    document.querySelector('.logo-orb').replaceChildren(img);
  }
  if (st.accentColor) {
    document.body.style.setProperty('--accent-teal', st.accentColor);
    document.body.style.setProperty('--accent-teal-glow', `color-mix(in srgb, ${st.accentColor} 25%, transparent)`);
  }
  $('print-title').textContent = st.printTitle;
  $('print-sub').textContent = st.printSubtitle;
  document.querySelector('.sidebar-search-box').hidden = st.quickFilter === false;

  const now = new Date();
  $('print-prop-name').textContent = `${st.entityLabel}: ${state.entityId || state.fastighet || 'Ej vald'}`;
  $('print-timestamp').textContent = `Utskriven: ${now.toLocaleDateString('sv-SE')} ${now.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}`;
}
