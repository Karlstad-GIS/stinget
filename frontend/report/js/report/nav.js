import { scanAndStyleRedactedFields } from './redaction.js';
import { renderQuickFacts } from './quickfacts.js';
import { renderExports } from './exports.js';

const $$ = (sel) => document.querySelectorAll(sel);

export function syncNavPlacement() {
  const isSidebarLayout = document.body.classList.contains('page-cockpit') || document.body.classList.contains('page-3col');
  const nav = document.querySelector('.section-nav');
  const sidebarContainer = document.getElementById('sidebar-nav-container');
  const output = document.getElementById('output');
  const wrapper = document.querySelector('.sections-wrapper');
  if (!nav) return;

  if (isSidebarLayout && sidebarContainer) {
    if (nav.parentElement !== sidebarContainer) sidebarContainer.appendChild(nav);
  } else if (output && wrapper) {
    if (nav.parentElement !== output || nav.nextElementSibling !== wrapper) output.insertBefore(nav, wrapper);
  }
}

function convertSectionsToDetails() {
  $$('section.section').forEach(sec => {
    if (sec.getAttribute('data-expandable') === 'false') return;

    const details = document.createElement('details');
    details.className = 'section';
    details.id = sec.id;
    details.open = true;

    const summary = document.createElement('summary');
    const h2 = sec.querySelector('header.section-header h2');
    if (h2) {
      summary.appendChild(h2.cloneNode(true));
    } else {
      const h2New = document.createElement('h2');
      h2New.textContent = sec.querySelector('.section-header')?.textContent || 'Sektion';
      summary.appendChild(h2New);
    }
    details.appendChild(summary);

    const groups = sec.querySelector('.groups');
    if (groups) {
      details.appendChild(groups);
    } else {
      sec.querySelector('header.section-header')?.remove();
      while (sec.firstChild) details.appendChild(sec.firstChild);
    }
    sec.parentNode.replaceChild(details, sec);
  });
}

const isTabbed = () => document.body.getAttribute('data-layout') === 'tabs' || document.body.classList.contains('page-3col');

function showSection(id, { smooth = false } = {}) {
  const target = document.getElementById(id);
  if (!target?.classList.contains('section')) return false;

  $$('.section-nav button').forEach(b => b.classList.toggle('active', b.getAttribute('data-section') === id));
  target.open = true;
  if (isTabbed()) {
    $$('.section').forEach(s => s.classList.toggle('is-tab-active', s === target));
    window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'instant' });
  } else {
    target.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant', block: 'start' });
  }
  return true;
}

function sectionUrl(id) {
  const url = new URL(window.location.href);
  url.searchParams.delete('token');
  url.hash = encodeURIComponent(id);
  return url.toString();
}

export function openSectionFromHash() {
  const id = decodeURIComponent(window.location.hash.slice(1));
  if (id) showSection(id);
}

function addSectionLinkButtons() {
  $$('.section').forEach(sec => {
    const host = sec.querySelector(':scope > summary') || sec.querySelector(':scope > header.section-header');
    if (!host || host.querySelector('.section-link-btn')) return;

    const title = host.textContent.trim();
    const icon = Object.assign(document.createElement('i'), { className: 'fa-solid fa-link' });
    const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'section-link-btn', title: 'Kopiera länk till sektionen' });
    btn.setAttribute('aria-label', `Kopiera länk till ${title}`);
    btn.append(icon);
    btn.addEventListener('click', (e) => {
      e.preventDefault(); // knappen ligger i <summary>: ska inte fälla ihop sektionen
      e.stopPropagation();
      history.replaceState(null, '', sectionUrl(sec.id));
      const done = (cls) => { icon.className = cls; setTimeout(() => { icon.className = 'fa-solid fa-link'; }, 1500); };
      navigator.clipboard.writeText(sectionUrl(sec.id)).then(() => done('fa-solid fa-check'), () => done('fa-solid fa-triangle-exclamation'));
    });
    host.append(btn);
  });
}

function setupNavigationTabs() {
  const navButtons = $$('.section-nav button');
  const sections = $$('.section');

  if (sections.length > 0 && !Array.from(sections).some(s => s.classList.contains('is-tab-active'))) {
    sections[0].classList.add('is-tab-active');
    navButtons[0]?.classList.add('active');
  }

  navButtons.forEach(btn => {
    if (btn.dataset.navBound === 'true') return;
    btn.dataset.navBound = 'true';

    btn.addEventListener('click', (e) => {
      const sectionId = btn.getAttribute('data-section');
      if (!sectionId) return;
      e.preventDefault();
      if (showSection(sectionId, { smooth: true })) history.replaceState(null, '', sectionUrl(sectionId));
    });
  });
}

function initScrollObserver() {
  const observer = new IntersectionObserver((entries) => {
    if (document.body.getAttribute('data-layout') === 'tabs') return;
    const visible = entries.filter(e => e.isIntersecting).pop()?.target;
    const navBtn = visible && document.querySelector(`.section-nav button[data-section="${visible.id}"]`);
    if (navBtn) {
      $$('.section-nav button').forEach(btn => btn.classList.remove('active'));
      navBtn.classList.add('active');
    }
  }, { root: null, rootMargin: '-20% 0px -60% 0px', threshold: 0 });

  $$('.section').forEach(sec => observer.observe(sec));
}

export function postRender(tpl, data) {
  convertSectionsToDetails();
  addSectionLinkButtons();
  syncNavPlacement();
  setupNavigationTabs();
  scanAndStyleRedactedFields();
  renderQuickFacts(tpl, data);
  renderExports(tpl, data);
  initScrollObserver();
}

window.addEventListener('hashchange', openSectionFromHash);
