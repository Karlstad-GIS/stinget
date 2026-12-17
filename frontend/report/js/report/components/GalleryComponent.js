import { createEl, getValueByPath, interpolateTemplate } from '../utils.js';
import { openImageLightbox } from '../lightbox.js';

export function renderGalleryComponent(galleryCfg, context = {}, depth = 0) {
  const { sourceObj = {}, rootData = {} } = context;
  const key = galleryCfg.key;
  let items = key ? (getValueByPath(sourceObj, key) ?? getValueByPath(rootData, key)) : sourceObj;

  const container = createEl('div', { class: 'image-gallery-container' });

  if (galleryCfg.title && galleryCfg.showTitle !== false) {
    container.appendChild(createEl('h4', { class: 'gallery-heading', text: galleryCfg.title }));
  }

  if (!items || (Array.isArray(items) && items.length === 0)) {
    if (galleryCfg.hideIfEmpty) return document.createDocumentFragment();
    container.appendChild(createEl('div', { class: 'gallery-empty', text: galleryCfg.emptyText || 'Inga bilder att visa' }));
    return container;
  }

  const imageList = Array.isArray(items) ? items : [items];
  const cols = galleryCfg.columns ?? 'auto';
  const grid = createEl('div', { class: `image-gallery-grid cols-${cols}` });
  const numericCols = Number.parseInt(cols, 10);
  if (Number.isInteger(numericCols) && numericCols > 0) {
    grid.style.setProperty('--gallery-cols', String(numericCols));
  }
  if (galleryCfg.maxWidth) {
    grid.style.maxWidth = typeof galleryCfg.maxWidth === 'number' ? `${galleryCfg.maxWidth}px` : galleryCfg.maxWidth;
  }

  imageList.forEach((item, idx) => {
    let rawSrc = '';
    let caption = '';

    if (typeof item === 'string') {
      rawSrc = item;
    } else if (typeof item === 'object' && item !== null) {
      if (galleryCfg.srcKey) {
        rawSrc = getValueByPath(item, galleryCfg.srcKey);
      } else {
        rawSrc = item.sokvag || item.url || item.src || item.href || item.image || item.path || item.uri || '';
      }

      if (galleryCfg.captionKey) {
        caption = getValueByPath(item, galleryCfg.captionKey);
      } else if (galleryCfg.captionTemplate) {
        caption = interpolateTemplate(galleryCfg.captionTemplate, { ...context, sourceObj: item });
      } else {
        caption = item.beskrivning || item.titel || item.title || item.caption || (item.sortering ? `Bild ${item.sortering}` : '');
      }
    }

    if (!rawSrc) return;

    let finalSrc = String(rawSrc);
    if (galleryCfg.srcTemplate) {
      finalSrc = interpolateTemplate(galleryCfg.srcTemplate, { ...context, sourceObj: item, src: rawSrc });
    } else if (galleryCfg.urlPrefix) {
      const prefix = galleryCfg.urlPrefix.endsWith('/') || finalSrc.startsWith('/') || finalSrc.startsWith('http') 
        ? galleryCfg.urlPrefix 
        : `${galleryCfg.urlPrefix}/`;
      if (!finalSrc.startsWith('http://') && !finalSrc.startsWith('https://') && !finalSrc.startsWith('data:')) {
        finalSrc = `${prefix}${finalSrc}`;
      }
    }

    const card = createEl('div', { class: 'image-gallery-card' });
    const imgWrap = createEl('div', { class: 'image-wrap' });
    const img = createEl('img', { 
      'data-src': finalSrc, 
      loading: 'lazy', 
      class: 'gallery-img lazy-img', 
      alt: caption || `Bild ${idx + 1}` 
    });

    img.addEventListener('error', () => {
      card.classList.add('image-broken');
      img.style.display = 'none';
      imgWrap.appendChild(createEl('div', { class: 'broken-image-placeholder', text: 'Kunde inte ladda bild' }));
    });

    const targetSelector = galleryCfg.target
      ? interpolateTemplate(galleryCfg.target, { ...context, sourceObj: item })
      : (typeof item === 'object' && item !== null ? item.target : null);

    if (targetSelector) {
      card.classList.add('clickable');
      card.setAttribute('role', 'link');
      card.setAttribute('title', `Gå till ${targetSelector}`);
      card.addEventListener('click', () => {
        const hash = targetSelector.startsWith('#') ? targetSelector.slice(1) : targetSelector;
        const el = document.getElementById(hash) || document.querySelector(targetSelector);
        if (el) {
          if (el.tagName === 'DETAILS' && !el.open) el.open = true;
          let p = el.parentElement;
          while (p) {
            if (p.tagName === 'DETAILS' && !p.open) p.open = true;
            p = p.parentElement;
          }
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          try { window.location.hash = hash; } catch (_) {}
        }
      });
    } else if (galleryCfg.lightbox !== false) {
      card.classList.add('clickable');
      card.addEventListener('click', () => openImageLightbox(finalSrc, caption));
    }

    imgWrap.appendChild(img);
    card.appendChild(imgWrap);

    if (caption) {
      card.appendChild(createEl('div', { class: 'gallery-caption', text: String(caption) }));
    }

    grid.appendChild(card);
  });

  container.appendChild(grid);
  return container;
}
