import { createEl } from './utils.js';

export function openFlyoutDrawer(title, renderContentFn) {
  let backdrop = document.getElementById('global-flyout-backdrop');
  let drawer = document.getElementById('global-flyout-drawer');

  if (!backdrop) {
    backdrop = createEl('div', { id: 'global-flyout-backdrop', class: 'flyout-backdrop' });
    drawer = createEl('div', { id: 'global-flyout-drawer', class: 'flyout-drawer' });

    const header = createEl('div', { class: 'flyout-header' });
    const titleEl = createEl('span', { class: 'flyout-title', id: 'global-flyout-title' });
    const closeBtn = createEl('button', { class: 'flyout-close-btn', html: '<i class="fa-solid fa-xmark"></i>' });
    
    header.appendChild(titleEl);
    header.appendChild(closeBtn);

    const body = createEl('div', { class: 'flyout-body', id: 'global-flyout-body' });

    drawer.appendChild(header);
    drawer.appendChild(body);

    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);

    const closeFlyout = () => {
      backdrop.classList.remove('open');
      drawer.classList.remove('open');
    };

    backdrop.addEventListener('click', closeFlyout);
    closeBtn.addEventListener('click', closeFlyout);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeFlyout();
    });
  }

  const titleEl = document.getElementById('global-flyout-title');
  const bodyEl = document.getElementById('global-flyout-body');

  if (titleEl) titleEl.textContent = title;
  if (bodyEl) {
    while (bodyEl.firstChild) bodyEl.removeChild(bodyEl.firstChild);
    if (typeof renderContentFn === 'function') {
      renderContentFn(bodyEl);
    }
  }

  backdrop.classList.add('open');
  drawer.classList.add('open');
}
