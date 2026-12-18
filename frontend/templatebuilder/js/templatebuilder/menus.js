const openMenus = () => [...document.querySelectorAll('.dropdown.open')];
const closeAll = (except = null) => openMenus().forEach(d => { if (d !== except) d.classList.remove('open'); });

function open(dropdown) {
  closeAll(dropdown);
  const toggle = dropdown.querySelector('.dropdown-toggle');
  const menu = dropdown.querySelector('.dropdown-menu');
  dropdown.classList.add('open');
  // Fast position så att menyn inte klipps av rubrikrader och kort; högerkant mot knappen, vänds uppåt nära nederkanten
  const box = toggle.getBoundingClientRect();
  menu.style.top = '0px';
  const height = menu.offsetHeight;
  const below = box.bottom + 4 + height <= window.innerHeight;
  menu.style.top = `${below ? box.bottom + 4 : Math.max(4, box.top - height - 4)}px`;
  menu.style.left = `${Math.max(4, Math.min(box.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 4))}px`;
}

export function initDropdowns() {
  document.addEventListener('click', (e) => {
    const toggle = e.target.closest('.dropdown-toggle');
    if (toggle) {
      e.preventDefault();
      e.stopPropagation(); // knappen kan ligga i en <summary> som annars fäller ihop raden
      const dropdown = toggle.closest('.dropdown');
      dropdown.classList.contains('open') ? closeAll() : open(dropdown);
    } else if (!e.target.closest('.dropdown-menu')) {
      closeAll();
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
  window.addEventListener('scroll', () => closeAll(), true);
  // Ett val i menyn stänger den; mousedown ska inte starta drag av raden bakom
  document.addEventListener('mousedown', (e) => { if (e.target.closest('.dropdown')) e.stopPropagation(); }, true);
  document.addEventListener('click', (e) => { if (e.target.closest('.dropdown-item')) closeAll(); });
}

export function createDropdown({ icon = 'fa-ellipsis', label = '', title = '', items, className = '' }) {
  const root = Object.assign(document.createElement('div'), { className: `dropdown ${className}`.trim() });
  const toggle = Object.assign(document.createElement('button'), { type: 'button', className: 'dropdown-toggle', title });
  toggle.setAttribute('aria-haspopup', 'menu');
  toggle.innerHTML = `<i class="fa-solid ${icon}"></i>${label ? ` <span>${label}</span>` : ''}`;
  const menu = Object.assign(document.createElement('div'), { className: 'dropdown-menu' });
  menu.setAttribute('role', 'menu');

  items.forEach(item => {
    if (item.separator) {
      menu.append(Object.assign(document.createElement('hr'), { className: 'dropdown-separator' }));
      return;
    }
    const btn = Object.assign(document.createElement('button'), {
      type: 'button',
      className: `dropdown-item${item.danger ? ' danger' : ''}${item.className ? ` ${item.className}` : ''}`,
      disabled: !!item.disabled
    });
    btn.setAttribute('role', 'menuitem');
    btn.innerHTML = `${item.icon ? `<i class="fa-solid ${item.icon}"></i>` : ''}<span></span>`;
    btn.lastChild.textContent = item.text;
    btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); item.onClick(); });
    menu.append(btn);
  });

  root.append(toggle, menu);
  return root;
}
