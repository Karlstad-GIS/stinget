export function setupReportFilter() {
  const input = document.getElementById('report-filter-input');
  if (!input || input.dataset.bound === 'true') return;
  input.dataset.bound = 'true';

  input.addEventListener('input', () => {
    const query = input.value.trim().toLowerCase();
    const sections = document.querySelectorAll('.section');
    const navButtons = document.querySelectorAll('.section-nav button');

    if (!query) {
      sections.forEach(sec => {
        sec.style.display = '';
        sec.querySelectorAll('tr, .card, .bento-tile, li, .nested-card, .flyout-summary-card').forEach(el => el.style.display = '');
      });
      navButtons.forEach(btn => btn.style.display = '');
      return;
    }

    sections.forEach(sec => {
      const matches = sec.textContent.toLowerCase().includes(query);
      sec.style.display = matches ? '' : 'none';
      if (matches && sec.tagName === 'DETAILS') sec.open = true;

      if (matches) {
        sec.querySelectorAll('tbody tr, .array-cards > .card, .nested-card').forEach(row => {
          row.style.display = row.textContent.toLowerCase().includes(query) ? '' : 'none';
        });
      }

      const navBtn = document.querySelector(`.section-nav button[data-section="${sec.id}"]`);
      if (navBtn) navBtn.style.display = matches ? '' : 'none';
    });
  });
}
