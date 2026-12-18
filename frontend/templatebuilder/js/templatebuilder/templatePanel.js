const STORAGE_KEY = 'templatebuilder.panelPane';

const read = () => { try { return localStorage.getItem(STORAGE_KEY); } catch { return null; } };
const write = (value) => { try { localStorage.setItem(STORAGE_KEY, value); } catch { } };

export function initTemplatePanel() {
  const panel = document.getElementById('template-panel');
  const toggle = document.getElementById('template-panel-toggle');
  const body = panel.querySelector('.template-panel-body');
  const tabs = [...panel.querySelectorAll('[data-pane-tab]')];
  const panes = [...panel.querySelectorAll('[data-pane]')];

  const show = (name) => {
    tabs.forEach(t => t.classList.toggle('active', t.dataset.paneTab === name));
    panes.forEach(p => { p.hidden = p.dataset.pane !== name; });
    write(name);
  };
  const setOpen = (open) => {
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('is-open', open);
  };

  tabs.forEach(t => t.addEventListener('click', () => { setOpen(true); show(t.dataset.paneTab); }));
  toggle.addEventListener('click', () => setOpen(body.hidden));
  show(read() && tabs.some(t => t.dataset.paneTab === read()) ? read() : tabs[0].dataset.paneTab);
  setOpen(false);
}
