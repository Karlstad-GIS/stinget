import { state } from './state.js';
import { getSettings } from './settings.js';
import { evaluateCondition, interpolateTemplate } from './utils.js';

export function renderQuickFacts(tpl, data) {
  const container = document.getElementById('quickfacts-kpi-container');
  if (!container) return;
  container.replaceChildren();

  const ctx = { rootData: { ...data, fastighet: state.fastighet || '' }, sourceObj: {}, serviceName: '' };

  getSettings(tpl).quickFacts.forEach(item => {
    if (item.showIf && !evaluateCondition(item.showIf, ctx)) return;
    const value = String(interpolateTemplate(item.expression || '', ctx)).trim();
    if (!value) return;

    const chip = document.createElement('div');
    chip.className = 'quickfact-chip';
    chip.append(
      Object.assign(document.createElement('span'), { className: 'quickfact-label', textContent: item.title }),
      Object.assign(document.createElement('strong'), { className: 'quickfact-value', textContent: value })
    );

    if (item.copyable) {
      chip.classList.add('quickfact-chip-copyable');
      chip.title = 'Klicka för att kopiera till urklipp';
      chip.insertAdjacentHTML('beforeend', ' <i class="fa-regular fa-copy copy-icon"></i>');
      chip.addEventListener('click', () => navigator.clipboard.writeText(value).then(() => {
        const icon = chip.querySelector('.copy-icon');
        icon.className = 'fa-solid fa-check copy-icon is-copied';
        setTimeout(() => { icon.className = 'fa-regular fa-copy copy-icon'; }, 1500);
      }));
    }
    container.appendChild(chip);
  });
}
