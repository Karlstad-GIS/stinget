const THEMES = {
  light: {
    '--color-bg': '#f8fafc',
    '--color-panel': '#ffffff',
    '--color-border': '#e2e8f0',
    '--color-text': '#0f172a',
    '--color-muted': '#64748b',
    '--color-accent': '#0284c7',
    '--color-hover': '#f1f5f9',
    '--color-drag': '#e0f2fe',
    '--color-drag-border': '#0284c7'
  },
  dark: {
    '--color-bg': '#0b0f19',
    '--color-panel': '#111827',
    '--color-border': '#1f2937',
    '--color-text': '#f8fafc',
    '--color-muted': '#94a3b8',
    '--color-accent': '#14b8a6',
    '--color-hover': '#1e293b',
    '--color-drag': '#134e4a',
    '--color-drag-border': '#14b8a6'
  }
};

let currentTheme = localStorage.getItem('tb-theme') || 'dark';

export function applyTheme(mode) {
  currentTheme = mode === 'light' ? 'light' : 'dark';
  localStorage.setItem('tb-theme', currentTheme);

  const root = document.documentElement;
  const themeVars = THEMES[currentTheme];
  for (const [key, val] of Object.entries(themeVars)) {
    root.style.setProperty(key, val);
  }

  if (currentTheme === 'light') {
    document.body.classList.add('light-theme');
  } else {
    document.body.classList.remove('light-theme');
  }

  const btn = document.getElementById('theme-toggle-btn');
  if (btn) {
    if (currentTheme === 'light') {
      btn.innerHTML = '<i class="fa-solid fa-moon"></i> <span>Mörkt läge</span>';
      btn.title = 'Växla till mörkt tema';
    } else {
      btn.innerHTML = '<i class="fa-solid fa-sun"></i> <span>Ljust läge</span>';
      btn.title = 'Växla till ljust tema';
    }
  }
}

export function initThemeToggle() {
  applyTheme(currentTheme);

  const btn = document.getElementById('theme-toggle-btn');
  if (btn) {
    btn.addEventListener('click', () => {
      applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
    });
  }
}

export const populateDropdown = initThemeToggle;