import { createEl, getValueByPath, resolveScopeValue, interpolateTemplate, translate, isRestrictedValue } from '../utils.js';

export function renderKpiComponent(config, context = {}) {
  const container = createEl('div', { class: 'kpi-grid' });
  const items = Array.isArray(config.items) ? config.items : [];

  items.forEach(item => {
    const card = createEl('div', { class: `kpi-card ${item.variant ? `kpi-${item.variant}` : ''}` });
    
    const label = item.title || translate(item.key || '');
    if (label) {
      card.appendChild(createEl('div', { class: 'kpi-label', text: label }));
    }

    let rawVal = '';
    const { sourceObj = {}, rootData = {} } = context;
    if (item.expression || item.template) {
      const exprStr = (item.expression || item.template || '').trim();
      if (!exprStr.includes('{') && !exprStr.includes('}') && !/[+\-*/<>=]/.test(exprStr)) {
        rawVal = resolveScopeValue(exprStr, context);
      } else {
        rawVal = interpolateTemplate(exprStr, context);
      }
    } else if (item.key) {
      rawVal = resolveScopeValue(item.key, context) ?? getValueByPath(sourceObj, item.key) ?? getValueByPath(rootData, item.key);
    }

    if (item.formatter && typeof item.formatter === 'function') {
      rawVal = item.formatter(rawVal);
    } else if (typeof rawVal === 'number') {
      rawVal = (item.type === 'text' || item.type === 'string') ? String(rawVal) : rawVal.toLocaleString('sv-SE');
    }

    const valueWrap = createEl('div', { class: 'kpi-value-wrapper' });
    const valEl = createEl('span', { class: 'kpi-value', text: String(rawVal ?? '-') });
    valueWrap.appendChild(valEl);

    if (item.unit && !isRestrictedValue(rawVal)) {
      const unitEl = createEl('span', { class: 'kpi-unit', text: ` ${item.unit}` });
      valueWrap.appendChild(unitEl);
    }

    card.appendChild(valueWrap);

    if (item.subtext) {
      const sub = interpolateTemplate(item.subtext, context);
      card.appendChild(createEl('div', { class: 'kpi-subtext', text: sub }));
    }

    const target = item.target;
    if (target) {
      card.classList.add('kpi-clickable');
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('title', `Gå till ${item.title || target}`);
      
      const linkIcon = createEl('span', { class: 'kpi-link-indicator', html: '<i class="fa-solid fa-arrow-down-long"></i>' });
      card.appendChild(linkIcon);

      const navigateToTarget = () => {
        const selector = target.startsWith('#') ? target.slice(1) : target;
        let targetEl = document.getElementById(selector);
        
        if (!targetEl) {
          targetEl = document.querySelector(`[data-service="${selector}"]`) || document.querySelector(`[data-section="${selector}"]`);
        }

        if (targetEl) {
          let curr = targetEl;
          while (curr && curr !== document.body) {
            if (curr.tagName === 'DETAILS') {
              curr.open = true;
            }
            curr = curr.parentElement;
          }

          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });

          targetEl.classList.remove('section-highlight-flash');
          void targetEl.offsetWidth;
          targetEl.classList.add('section-highlight-flash');
          setTimeout(() => targetEl.classList.remove('section-highlight-flash'), 2500);
        }
      };

      card.addEventListener('click', navigateToTarget);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigateToTarget();
        }
      });
    }

    container.appendChild(card);
  });

  return container;
}
