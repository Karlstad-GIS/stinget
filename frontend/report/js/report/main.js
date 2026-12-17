import { getServices, getTranslation, getValuemap, getTemplates } from './configService.js';
import { renderFromConfig } from './renderer.js';
import { getSettings } from './settings.js';
import { state } from './state.js';

function showLoading(message, subtext = '') {
  const out = document.getElementById('output');
  if (!out) return;
  out.innerHTML = `
    <div class="report-loading-state card" role="status" aria-live="polite" style="margin: 40px auto; max-width: 520px; text-align: center; padding: 40px 24px;">
      <i class="fa-solid fa-spinner fa-spin" style="font-size: 36px; color: var(--color-accent, #0284c7); margin-bottom: 16px;"></i>
      <h3 style="margin-bottom: 8px;">${message}</h3>
      <p id="report-loading-progress" style="color: var(--color-muted, #64748b); margin: 0;">${subtext}</p>
    </div>`;
}

function updateLoadingProgress(completed, total) {
  const el = document.getElementById('report-loading-progress');
  if (el && total > 0) {
    el.textContent = `Samlar in data från register (${completed} av ${total})...`;
  }
}

export async function loadReport(searchParams, options = {}) {
  const tokenParam = searchParams.get('token') || '';
  const templateParam = searchParams.get('template') || 'default';

  showLoading('Laddar rapport...', 'Läser in konfiguration...');

  await getTranslation();
  await getValuemap();
  const currentTemplate = await getTemplates(templateParam);
  if (currentTemplate?.services) {
    const st = getSettings(currentTemplate);
    const entityParam = st.entityParam || 'fastighet';
    const entityLabel = st.entityLabel || 'Fastighet';
    const entityValue = searchParams.get(entityParam) || searchParams.get('fastighet') || '';
    state.entityId = entityValue || null;
    if (!state.fastighet && entityValue) state.fastighet = entityValue;

    await options.beforeRender?.(currentTemplate);

    if (entityValue) {
      showLoading('Hämtar registerdata...', `Samlar in data från register (0 av ${currentTemplate.services.length})...`);
    }

    const serviceObj = await getServices(
      currentTemplate.services,
      entityValue,
      tokenParam,
      entityParam,
      updateLoadingProgress
    );
    if (Object.keys(serviceObj).length === 0) {
      console.warn('The object is empty');
      const out = document.getElementById('output');
      if (out) {
        out.innerHTML = `
          <div class="report-empty-state card" style="margin: 40px auto; max-width: 600px; text-align: center; padding: 40px 24px;">
            <i class="fa-solid fa-circle-exclamation" style="font-size: 40px; color: var(--color-accent, #0284c7); margin-bottom: 16px;"></i>
            <h3 style="margin-bottom: 8px;">Ingen data kunde hämtas</h3>
            <p style="color: var(--color-muted, #64748b); line-height: 1.6;">
              ${entityValue ? `Kunde inte hämta data för ${entityLabel.toLowerCase()}. Kontrollera att tjänsten är tillgänglig och att du har behörighet.` : `Inget objekt har valts. Ange parametern <code>?${entityParam}=&lt;id&gt;</code> i URL:en.`}
            </p>
          </div>`;
      }
      return;
    }
    renderFromConfig(currentTemplate, serviceObj);
  }
}
