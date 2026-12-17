import { evaluateCondition, createEl } from './utils.js';
import { registerComponent } from './components/ComponentRegistry.js';
import { setMapConfig } from './mapLayers.js';
import { getSettings } from './settings.js';
import { openImageLightbox } from './lightbox.js';
import { renderGroupBody } from './group.js';
import { getItemSummaryTag, getItemTitle, renderRedactedWarning } from './values.js';
import { renderHtmlComponent } from './components/HtmlComponent.js';
import { renderKpiComponent } from './components/KpiComponent.js';
import { renderGalleryComponent } from './components/GalleryComponent.js';
import { renderMapComponent } from './components/MapComponent.js';

registerComponent(['static', 'html'], renderHtmlComponent);
registerComponent(['kpi', 'stats'], renderKpiComponent);
registerComponent(['gallery', 'image-gallery'], renderGalleryComponent);
registerComponent(['map', 'map-geometry'], renderMapComponent);

function renderFromConfig(template, data, options = {}) {
  const settings = getSettings(template);
  setMapConfig(settings.map);
  window.lastRenderedTemplate = template;
  window.lastRenderedData = data;
  const out = document.getElementById('output');
  if (!out) return;

  while (out.firstChild) {
    out.removeChild(out.firstChild);
  }

  const nav = createEl('nav', { class: 'section-nav' });
  const wrapper = createEl('div');
  const templateSections = template.sections || [];

  const navFragment = document.createDocumentFragment();
  const mainFragment = document.createDocumentFragment();

  templateSections.forEach((section, idx) => {
    const serviceData = data[section.service] || {};
    const sectionContext = { sourceObj: serviceData, serviceName: section.service, rootData: data };

    if (section.showIf && !evaluateCondition(section.showIf, sectionContext)) {
      return;
    }

    const secId = section.name || ('section-' + idx);
    let sec;

    const isExpandable = section.expandable === true || (section.expanded === false && section.expandable !== false);
    if (isExpandable) {
      sec = createEl('details', { class: 'section', id: secId });
      if (section.expanded !== false) sec.open = true;

      const summary = createEl('summary', { class: 'section-header' });
      summary.appendChild(createEl('span', { class: 'section-header', text: section.title || section.name || '' }));
      sec.appendChild(summary);
    } else {
      sec = createEl('section', { class: 'section', id: secId });
      sec.setAttribute('data-expandable', 'false');
      if (section.showTitle !== false) {
        const secHeader = createEl('header', { class: 'section-header' });
        secHeader.appendChild(createEl('h2', { text: section.title || section.name || '' }));
        sec.appendChild(secHeader);
      }
    }
    sec.setAttribute('data-service', section.service);

    const navBtn = createEl('button', { text: section.title || section.name || ('Sektion ' + (idx + 1)) });
    navBtn.setAttribute('data-section', secId);
    if (idx === 0) navBtn.classList.add('active');

    navBtn.addEventListener('click', () => {
      nav.querySelectorAll('button').forEach(btn => btn.classList.remove('active'));
      navBtn.classList.add('active');
      const targetSec = document.getElementById(secId);
      if (targetSec) targetSec.scrollIntoView({ behavior: 'smooth' });
    });
    navFragment.appendChild(navBtn);

    const groupsWrap = createEl('div', { class: 'groups' });
    if (serviceData.status === 'restricted') {
      groupsWrap.appendChild(renderRedactedWarning(serviceData.message));
    } else {
      const features = Array.isArray(serviceData.features) ? serviceData.features : null;

      if (features && features.length > 0) {
        const secThreshold = section.inspectorThreshold || 4;
        const isSecAutoInspector = (section.arrayLayout === 'auto' || window.reportDisposition === 'auto') && features.length > secThreshold;
        const isSecInspector = section.arrayLayout === 'inspector' || window.reportDisposition === 'inspector' || isSecAutoInspector;

        if (isSecInspector) {
          const workspace = createEl('div', { class: 'inspector-workspace' });
          const navEl = createEl('div', { class: 'inspector-nav' });
          const canvasEl = createEl('div', { class: 'inspector-canvas' });
          const navButtons = [];

          const renderFeatureInto = (target, idx) => {
            const feature = features[idx];
            const itemProps = feature.properties || {};
            const canvasHeader = createEl('div', { class: 'inspector-canvas-header' });
            canvasHeader.appendChild(createEl('h3', { text: getItemTitle(itemProps, idx, section) }));
            target.appendChild(canvasHeader);

            (section.groups || []).forEach(group => {
              renderGroupBody(group, data, target, {
                sourceObj: itemProps,
                feature,
                serviceName: section.service,
                sectionLayout: section.layout,
                inCard: true,
                featureLoop: true
              });
            });
          };

          const renderActiveFeature = (activeIdx) => {
            while (canvasEl.firstChild) canvasEl.removeChild(canvasEl.firstChild);
            navButtons.forEach((btn, bi) => btn.classList.toggle('active', bi === activeIdx));
            if (features[activeIdx]) renderFeatureInto(canvasEl, activeIdx);
          };

          workspace._renderAllForPrint = () => {
            const all = createEl('div', { class: 'inspector-print-all' });
            features.forEach((_, i) => {
              const item = createEl('div', { class: 'card' });
              renderFeatureInto(item, i);
              all.appendChild(item);
            });
            workspace.appendChild(all);
            return () => all.remove();
          };

          features.forEach((f, fi) => {
            const itemProps = f.properties || {};
            const navItem = createEl('button', { class: 'inspector-nav-item' + (fi === 0 ? ' active' : '') });
            const titleText = getItemTitle(itemProps, fi, section);
            const primaryTag = getItemSummaryTag(itemProps, section.titleField);

            const titleEl = createEl('span', { class: 'inspector-item-title', text: titleText });
            navItem.appendChild(titleEl);

            if (primaryTag && primaryTag !== titleText) {
              navItem.appendChild(createEl('span', { class: 'inspector-item-tag', text: primaryTag }));
            }

            navItem.addEventListener('click', () => {
              renderActiveFeature(fi);
            });

            navButtons.push(navItem);
            navEl.appendChild(navItem);
          });

          renderActiveFeature(0);
          workspace.appendChild(navEl);
          workspace.appendChild(canvasEl);
          groupsWrap.appendChild(workspace);
        } else {
          const multipleFeatures = features.length > 1;
          const wrapperCards = createEl('div', { class: multipleFeatures ? 'array-cards' : '' });
          const cardsFragment = document.createDocumentFragment();

          features.forEach((f, fi) => {
            const itemProps = f.properties || {};
            const card = createEl('div', { class: multipleFeatures ? 'card' : '' });
            const titleText = getItemTitle(itemProps, fi, section);
            
            if (multipleFeatures && section.showArrayTitle !== false) {
              card.appendChild(createEl('h4', { text: titleText }));
            }

            (section.groups || []).forEach(group => {
              renderGroupBody(group, data, card, {
                sourceObj: itemProps,
                feature: f,
                serviceName: section.service,
                sectionLayout: section.layout,
                inCard: true,
                featureLoop: true
              });
            });

            cardsFragment.appendChild(card);
          });

          wrapperCards.appendChild(cardsFragment);
          groupsWrap.appendChild(wrapperCards);
        }
      } else {
        const isBentoMode = section.layout === 'bento' || window.reportDisposition === 'bento';
        const isSplitMode = section.layout === 'split' || window.reportDisposition === 'split';
        const sectionGroups = section.groups || [];

        if (isBentoMode && sectionGroups.length > 0) {
          const bentoGrid = createEl('div', { class: 'bento-grid' });
          sectionGroups.forEach((group, gi) => {
            let spanClass = 'bento-span-12';
            if (group.type === 'kpi' || group.type === 'stats') spanClass = 'bento-span-4';
            else if (group.fields && group.fields.length <= 4) spanClass = 'bento-span-6';
            else if (group.fields && group.fields.length > 4) spanClass = 'bento-span-8';
            else if (group.content) spanClass = 'bento-span-6';
            if (group.span) spanClass = `bento-span-${group.span}`;

            const tile = createEl('div', { class: `bento-tile ${spanClass}` });
            if (gi === 0 && (group.type === 'kpi' || group.title)) {
              tile.classList.add('bento-hero');
            }
            if (group.title && group.showTitle !== false) {
              tile.appendChild(createEl('div', { class: 'bento-tile-header', text: group.title }));
            }
            renderGroupBody(group, data, tile, { sourceObj: serviceData, serviceName: section.service, inCard: true });
            bentoGrid.appendChild(tile);
          });
          groupsWrap.appendChild(bentoGrid);
        } else if (isSplitMode && sectionGroups.length > 1) {
          const splitContainer = createEl('div', { class: 'section-split-container' });
          const sidebarPane = createEl('aside', { class: 'section-sidebar-pane' });
          const mainPane = createEl('div', { class: 'section-main-pane' });

          const sidebarGroups = sectionGroups.filter((g, i) => g.pane === 'sidebar' || (i === 0 && !sectionGroups.some(x => x.pane === 'sidebar')));
          const mainGroups = sectionGroups.filter(g => !sidebarGroups.includes(g));

          sidebarGroups.forEach(group => {
            const groupEl = createEl('div', { class: 'group group-sidebar' });
            renderGroupBody(group, data, groupEl, { sourceObj: serviceData, serviceName: section.service, inCard: false });
            sidebarPane.appendChild(groupEl);
          });

          mainGroups.forEach(group => {
            const groupEl = createEl('div', { class: 'group' });
            renderGroupBody(group, data, groupEl, { sourceObj: serviceData, serviceName: section.service, inCard: false });
            mainPane.appendChild(groupEl);
          });

          splitContainer.appendChild(sidebarPane);
          splitContainer.appendChild(mainPane);
          groupsWrap.appendChild(splitContainer);
        } else {
          sectionGroups.forEach(group => {
            const groupEl = createEl('div', { class: 'group' });
            const rendered = renderGroupBody(group, data, groupEl, { 
              sourceObj: serviceData,
              serviceName: section.service, 
              sectionLayout: section.layout,
              inCard: false 
            });
            if (rendered !== false) {
              groupsWrap.appendChild(groupEl);
            }
          });
        }
      }
    }

    sec.appendChild(groupsWrap);
    mainFragment.appendChild(sec);
  });

  nav.appendChild(navFragment);
  wrapper.appendChild(mainFragment);
  wrapper.className = 'sections-wrapper';

  const isSidebarLayout = document.body.classList.contains('page-cockpit') || document.body.classList.contains('page-3col');
  const sidebarNavTarget = document.getElementById('sidebar-nav-container');
  const countBadge = document.getElementById('nav-count-badge');
  if (countBadge) countBadge.textContent = String(templateSections.length);

  if (isSidebarLayout && sidebarNavTarget) {
    while (sidebarNavTarget.firstChild) sidebarNavTarget.removeChild(sidebarNavTarget.firstChild);
    sidebarNavTarget.appendChild(nav);
  } else {
    if (sidebarNavTarget) {
      while (sidebarNavTarget.firstChild) sidebarNavTarget.removeChild(sidebarNavTarget.firstChild);
    }
    out.appendChild(nav);
  }
  
  out.appendChild(wrapper);

  initLazyImages(out);
}

function initLazyImages(rootEl = document) {
  const isElementInOpenTree = (el) => {
    let parent = el.parentElement;
    while (parent && parent !== document.body) {
      if (parent.tagName === 'DETAILS' && !parent.open) {
        return false;
      }
      parent = parent.parentElement;
    }
    return true;
  };

  const loadImg = (img) => {
    if (img.dataset.src && !img.src) {
      img.src = img.dataset.src;
      img.removeAttribute('data-src');
    }
  };

  let observer = null;
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const img = entry.target;
          if (isElementInOpenTree(img)) {
            loadImg(img);
            obs.unobserve(img);
          }
        }
      });
    }, { rootMargin: '200px 0px' });
  }

  const lazyImgs = rootEl.querySelectorAll('img[data-src]');
  lazyImgs.forEach(img => {
    if (isElementInOpenTree(img)) {
      if (observer) {
        observer.observe(img);
      } else {
        loadImg(img);
      }
    }
  });

  rootEl.querySelectorAll('details').forEach(detailsEl => {
    detailsEl.addEventListener('toggle', () => {
      if (detailsEl.open) {
        const nestedLazyImgs = detailsEl.querySelectorAll('img[data-src]');
        nestedLazyImgs.forEach(img => {
          if (isElementInOpenTree(img)) {
            if (observer) {
              observer.observe(img);
            } else {
              loadImg(img);
            }
          }
        });
      }
    });
  });
}

export { renderFromConfig, openImageLightbox };
export { openFlyoutDrawer } from './flyout.js';
