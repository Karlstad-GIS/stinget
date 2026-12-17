import { interpolateString, interpolateTemplate, isNumeric, isRestrictedValue, translate, createEl, getContentEl, getValueByPath, sanitizeHtml } from './utils.js';
import { renderComponent } from './components/ComponentRegistry.js';
import { openImageLightbox } from './lightbox.js';
import { openFlyoutDrawer } from './flyout.js';

export function getItemSummaryTag(item, customField) {
  if (!item || typeof item !== 'object') return '';
  if (customField) {
    const val = getValueByPath(item, customField);
    if (val !== undefined && val !== null && String(val).trim()) return String(val).trim();
  }
  const candidateKeys = ['namn', 'beteckning', 'byggnadstyp', 'funktion', 'beskrivning', 'adress', 'byggar', 'klassificering', 'fastighet', 'id'];
  for (const k of candidateKeys) {
    if (item[k] !== undefined && item[k] !== null && String(item[k]).trim()) {
      return String(item[k]).trim();
    }
  }
  return '';
}

export function getItemTitle(item, idx, cfg = {}) {
  const baseTitle = cfg.arrayTitle || cfg.title || 'Objekt';
  const customField = cfg.titleField;

  if (customField) {
    const val = getValueByPath(item, customField);
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }

  if (cfg.titleTemplate) {
    let res = interpolateTemplate(cfg.titleTemplate, { sourceObj: item, rootData: window.lastRenderedData || {} }).trim();
    if (res && res !== '()' && res !== '-') return res;
  }

  const tag = getItemSummaryTag(item);
  if (tag) {
    return tag;
  }

  return `${baseTitle} ${idx + 1}`;
}

export function renderRedactedWarning(messageText, isInline = false) {
  const cleanMessage = (messageText || 'Åtkomst Begränsad').replace(/[\[\]]/g, '');
  const container = createEl(isInline ? 'span' : 'div', { class: 'redacted-warning' });
  
  if (isInline) {
    container.style.display = 'inline-block';
    container.style.marginTop = '10px';
  } else {
    container.style.padding = '10px 0';
  }

  const lockIcon = createEl('i', { class: 'fa-solid fa-lock' });
  lockIcon.style.marginRight = '6px';
  
  container.appendChild(lockIcon);
  container.appendChild(document.createTextNode(cleanMessage));
  return container;
}

function isImageArray(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return false;
  return arr.every(item => {
    if (typeof item === 'string') {
      return /\.(jpg|jpeg|png|gif|webp|svg)(\?.*)?$/i.test(item);
    }
    if (typeof item === 'object' && item !== null) {
      return Boolean(item.sokvag || item.url || item.src || item.href || item.image || item.path || item.uri);
    }
    return false;
  });
}

function renderObjectAsDL(obj, urlPrefix = '') {
  const dl = createEl('dl', { class: 'nested-dl' });

  const isImgObj = typeof obj === 'object' && obj !== null && Boolean(obj.sokvag || obj.url || obj.src || obj.href || obj.image);
  if (isImgObj) {
    let rawSrc = obj.sokvag || obj.url || obj.src || obj.href || obj.image || '';
    let finalSrc = String(rawSrc);
    if (urlPrefix && !finalSrc.startsWith('http://') && !finalSrc.startsWith('https://') && !finalSrc.startsWith('data:')) {
      const prefix = urlPrefix.endsWith('/') || finalSrc.startsWith('/') ? urlPrefix : (urlPrefix + '/');
      finalSrc = prefix + finalSrc;
    }
    const caption = obj.beskrivning || obj.titel || obj.title || obj.caption || '';
    const imgCard = createEl('div', { class: 'image-gallery-card single-nested-image' });
    const imgWrap = createEl('div', { class: 'image-wrap' });
    const img = createEl('img', { 
      'data-src': finalSrc, 
      class: 'gallery-img lazy-img', 
      loading: 'lazy', 
      alt: caption || 'Bild' 
    });
    img.addEventListener('click', () => openImageLightbox(finalSrc, caption));
    imgWrap.appendChild(img);
    imgCard.appendChild(imgWrap);
    if (caption) imgCard.appendChild(createEl('div', { class: 'gallery-caption', text: String(caption) }));
    return imgCard;
  }

  for (const [key, value] of Object.entries(obj)) {
    if (value === null || value === undefined || value === '') continue;

    const dt = createEl('dt', { text: translate(key) });
    const dd = createEl('dd');

    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      const isPrimitive = value.every(v => typeof v !== 'object' || v === null);
      if (isPrimitive) {
        dd.appendChild(createEl('span', { text: value.map(String).join(', ') }));
      } else {
        const nestedList = createEl('div', { class: 'nested-array-container' });
        value.forEach((item, i) => {
          const c = createEl('div', { class: 'nested-card' });
          if (value.length > 1) c.appendChild(createEl('strong', { text: '#' + (i + 1) + ' ' }));
          if (typeof item === 'object' && item !== null) {
            c.appendChild(renderObjectAsDL(item, urlPrefix));
          } else {
            c.appendChild(createEl('span', { text: String(item) }));
          }
          nestedList.appendChild(c);
        });
        dd.appendChild(nestedList);
      }
    } else if (typeof value === 'object') {
      dd.appendChild(renderObjectAsDL(value, urlPrefix));
    } else {
      let finalSrc = String(value);
      if (urlPrefix && !finalSrc.startsWith('http://') && !finalSrc.startsWith('https://') && !finalSrc.startsWith('data:')) {
        const prefix = urlPrefix.endsWith('/') || finalSrc.startsWith('/') ? urlPrefix : (urlPrefix + '/');
        finalSrc = prefix + finalSrc;
      }
      dd.appendChild(getContentEl(value, key, { urlPrefix }));
    }

    dl.appendChild(dt);
    dl.appendChild(dd);
  }

  return dl;
}

export function renderNestedValue(val, parentCfg, fieldCfg, context, depth) {
  const isFlyoutRequested = fieldCfg && (
    fieldCfg.renderAs === 'flyout' ||
    fieldCfg.renderAs === 'flyout-link' ||
    fieldCfg.flyout === true ||
    (fieldCfg.nestedLayout === 'flyout')
  );

  if (isFlyoutRequested) {
    const isLinkStyle = fieldCfg.renderAs === 'flyout-link';
    const labelTitle = fieldCfg.flyoutTitle || fieldCfg.title || translate(fieldCfg.key || 'Detaljer');
    const defaultBtnText = Array.isArray(val) ? `${val.length} st` : (typeof val === 'string' || typeof val === 'number' ? String(val) : 'Visa detaljer');
    const btnText = fieldCfg.buttonText || defaultBtnText;
    const btnClass = isLinkStyle ? 'flyout-link-btn flyout-inline-link' : 'flyout-link-btn flyout-action-pill';
    const iconClass = isLinkStyle ? 'fa-arrow-up-right-from-square' : 'fa-folder-open';

    const flyoutBtn = createEl('button', { type: 'button', class: btnClass });
    flyoutBtn.append(createEl('i', { class: `fa-solid ${iconClass}` }), ' ', createEl('span', { text: btnText }));

    flyoutBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openFlyoutDrawer(labelTitle, (bodyEl) => {
        if (Array.isArray(val)) {
          if (val.length === 0) {
            bodyEl.appendChild(createEl('p', { text: 'Inga poster att visa' }));
          } else {
            const isPrim = val.every(item => typeof item !== 'object' || item === null);
            if (isPrim) {
              const ul = createEl('ul', { class: 'flyout-primitive-list' });
              val.forEach(v => ul.appendChild(createEl('li', { text: String(v) })));
              bodyEl.appendChild(ul);
            } else {
              const listContainer = createEl('div', { class: 'flyout-nested-list' });
              val.forEach((item, idx) => {
                const card = createEl('div', { class: 'card flyout-nested-card' });
                const itemTitle = getItemTitle(item, idx, fieldCfg);
                card.appendChild(createEl('h4', { text: itemTitle }));
                if (typeof item === 'object' && item !== null) {
                  card.appendChild(renderObjectAsDL(item, fieldCfg?.urlPrefix));
                } else {
                  card.appendChild(createEl('span', { text: String(item) }));
                }
                listContainer.appendChild(card);
              });
              bodyEl.appendChild(listContainer);
            }
          }
        } else if (typeof val === 'object' && val !== null) {
          const card = createEl('div', { class: 'card flyout-nested-card' });
          card.appendChild(renderObjectAsDL(val, fieldCfg?.urlPrefix));
          bodyEl.appendChild(card);
        } else {
          bodyEl.appendChild(getContentEl(val, fieldCfg?.key, fieldCfg, context));
        }
      });
    });

    return flyoutBtn;
  }

  if (fieldCfg && fieldCfg.renderAs === 'html') {
    if (val === null || val === undefined || val === '') return createEl('span');
    return createEl('div', { class: 'custom-html-block backend-html', html: sanitizeHtml(String(val)) });
  }

  if (fieldCfg && (fieldCfg.renderAs === 'badge' || fieldCfg.type === 'badge')) {
    if (val === null || val === undefined || val === '') return createEl('span');
    const badgeSpan = createEl('span', {
      class: `status-badge ${fieldCfg.variant ? `badge-${fieldCfg.variant}` : 'badge-default'}`,
      text: String(val)
    });
    if (fieldCfg.unit && !isRestrictedValue(val)) {
      badgeSpan.appendChild(createEl('span', { class: 'field-unit', text: ` ${fieldCfg.unit}` }));
    }
    return badgeSpan;
  }

  if (fieldCfg && (fieldCfg.renderAs === 'link' || fieldCfg.type === 'link')) {
    if (val === null || val === undefined || val === '') return createEl('span');
    let hrefUrl = fieldCfg.href ? interpolateString(fieldCfg.href, { ...context, thisVal: val, value: val }) : String(val);
    if (fieldCfg.urlPrefix && !/^https?:\/\//i.test(hrefUrl)) hrefUrl = fieldCfg.urlPrefix + hrefUrl;
    const linkEl = createEl('a', {
      class: 'field-custom-link',
      href: hrefUrl,
      target: '_blank',
      rel: 'noopener noreferrer'
    });
    linkEl.appendChild(createEl('span', { text: fieldCfg.linkText || String(val) }));
    linkEl.appendChild(createEl('i', {
      class: 'fa-solid fa-arrow-up-right-from-square',
      style: 'font-size: 10px; margin-left: 4px; opacity: 0.7;'
    }));
    if (fieldCfg.unit && !isRestrictedValue(val)) {
      linkEl.appendChild(createEl('span', { class: 'field-unit', text: ` ${fieldCfg.unit}` }));
    }
    return linkEl;
  }

  if (Array.isArray(val)) {
    if (val.length === 0) {
      return createEl('span', { class: 'empty-data text-muted', text: '–' });
    }

    const fieldKey = (fieldCfg && fieldCfg.key) ? fieldCfg.key.toLowerCase() : '';
    const prefixToUse = fieldCfg?.urlPrefix || context?.urlPrefix || (context?.galleryCfg?.urlPrefix) || '';
    if (fieldKey.includes('bild') || fieldKey.includes('image') || fieldKey.includes('photo') || isImageArray(val)) {
      return renderComponent('gallery', {
        key: '',
        urlPrefix: prefixToUse,
        columns: (fieldCfg && fieldCfg.columns) || 3,
        lightbox: true,
        showTitle: false
      }, { ...context, sourceObj: val }, depth);
    }

    const isPrimitiveArray = val.every(item => typeof item !== 'object' || item === null);
    if (isPrimitiveArray) {
      const formattedValues = val.map(v => {
        if (v === null || v === undefined) return '';
        if (typeof v === 'boolean') return v ? 'Ja' : 'Nej';
        if (typeof v === 'number') {
          return (fieldCfg && (fieldCfg.type === 'text' || fieldCfg.type === 'string'))
            ? String(v)
            : (isNumeric(v) ? v.toLocaleString('sv-SE') : String(v));
        }
        return String(v);
      }).filter(Boolean);

      return createEl('span', { 
        class: 'primitive-array-value', 
        text: formattedValues.join(', ') 
      });
    }

    const wrapper = createEl('div', { class: 'nested-array-container' });
    val.forEach((item, idx) => {
      const itemCard = createEl('div', { class: 'nested-card' });
      if (val.length > 1) {
        itemCard.appendChild(createEl('strong', { class: 'nested-card-title', text: '#' + (idx + 1) }));
      }

      if (typeof item === 'object' && item !== null) {
        itemCard.appendChild(renderObjectAsDL(item));
      } else {
        itemCard.appendChild(createEl('span', { text: String(item) }));
      }

      wrapper.appendChild(itemCard);
    });

    return wrapper;
  }

  if (typeof val === 'string' && (/\.(jpg|jpeg|png|gif|webp|svg)(\?.*)?$/i.test(val) || (fieldCfg && (fieldCfg.srcKey || fieldCfg.urlPrefix)))) {
    let finalSrc = val;
    const urlPrefix = fieldCfg?.urlPrefix || (context?.galleryCfg?.urlPrefix);
    if (urlPrefix && !finalSrc.startsWith('http://') && !finalSrc.startsWith('https://') && !finalSrc.startsWith('data:')) {
      const prefix = urlPrefix.endsWith('/') || finalSrc.startsWith('/') ? urlPrefix : (urlPrefix + '/');
      finalSrc = prefix + finalSrc;
    }
    const singleImgWrap = createEl('div', { class: 'single-image-preview' });
    const img = createEl('img', { 
      'data-src': finalSrc, 
      class: 'gallery-img preview-img lazy-img', 
      loading: 'lazy' 
    });
    img.addEventListener('click', () => openImageLightbox(finalSrc, translate(fieldCfg?.key || '')));
    singleImgWrap.appendChild(img);
    return singleImgWrap;
  }

  if (typeof val === 'object' && val !== null) {
    return renderObjectAsDL(val, fieldCfg?.urlPrefix);
  }

  const lookupKey = parentCfg?.service && parentCfg?.key ? (parentCfg.service + '.' + parentCfg.key + '.' + (fieldCfg?.key || '')) : (fieldCfg?.key || '');
  return getContentEl(val, lookupKey, fieldCfg, context);
}
