import { createEl, interpolateTemplate, sanitizeHtml } from '../utils.js';

export function renderHtmlComponent(config, context = {}) {
  const content = config.content || '';
  const renderedHtml = interpolateTemplate(content, context);
  return createEl('div', { class: 'custom-html-block', html: sanitizeHtml(renderedHtml) });
}
