import { config } from './configService.js';
import { state } from './state.js';
import { getSettings } from './settings.js';
import { evaluateCondition } from './utils.js';

const authHeaders = () => ({ Authorization: `Bearer ${state.token}` });

async function fetchGroups() {
  try {
    const resp = await fetch(config.profileUrl, { headers: authHeaders() });
    if (!resp.ok) return [];
    return ((await resp.json()).groups || []).map(g => g.toUpperCase());
  } catch (err) {
    console.error('Kunde inte hämta användarprofil för exportbehörighet:', err);
    return [];
  }
}

function saveBlob(blob, filename) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
  a.click();
  URL.revokeObjectURL(a.href);
}

async function runExport(ex) {
  const idValue = state.entityId || state.fastighet;
  const resp = await fetch(`${config.exportUrl}${ex.service}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ ids: [idValue], fastigheter: [idValue] })
  });
  if (!resp.ok) throw new Error(`Export svarade ${resp.status}`);

  if ((resp.headers.get('content-type') || '').includes('application/json')) {
    const json = await resp.json();
    saveBlob(new Blob([JSON.stringify(json.data, null, 2)], { type: 'application/json' }), json.filename || `${ex.service}export.json`);
  } else {
    const name = /filename="?([^";]+)"?/.exec(resp.headers.get('content-disposition') || '')?.[1];
    saveBlob(await resp.blob(), name || `${ex.service}export.xlsx`);
  }
}

function buildButton(ex) {
  const btn = Object.assign(document.createElement('button'), { className: 'excel-export-btn' });
  btn.dataset.export = ex.service;
  const setLabel = (icon, text) => { btn.replaceChildren(Object.assign(document.createElement('i'), { className: icon }), ` ${text}`); };
  const label = ex.title || 'Exportera';
  setLabel('fa-solid fa-file-excel', label);

  btn.addEventListener('click', async (e) => {
    e.preventDefault();
    btn.disabled = true;
    setLabel('fa-solid fa-spinner fa-spin', 'Genererar...');
    try {
      await runExport(ex);
    } catch (err) {
      console.error('Export error:', err);
      alert('Fel vid export: du saknar behörighet eller servern svarade med ett fel.');
    } finally {
      btn.disabled = false;
      setLabel('fa-solid fa-file-excel', label);
    }
  });
  return btn;
}

export async function renderExports(tpl, data) {
  let userGroups = null;
  for (const ex of getSettings(tpl).exports) {
    const wrap = document.querySelector(`[data-service="${ex.service}"] .groups`);
    if (!wrap || wrap.querySelector(`[data-export="${ex.service}"]`)) continue;
    if (ex.showIf && !evaluateCondition(ex.showIf, { rootData: data, sourceObj: {} })) continue;
    if (ex.groups?.length) {
      userGroups ??= await fetchGroups();
      if (!ex.groups.some(g => userGroups.includes(g.toUpperCase()))) continue;
    }
    wrap.appendChild(buildButton(ex));
  }
}
