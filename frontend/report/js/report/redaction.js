export function scanAndStyleRedactedFields() {
  document.querySelectorAll('span, dd, td, .kv-value').forEach(el => {
    if (el.children.length > 0 && Array.from(el.children).some(child => child.textContent.includes('Åtkomst Begränsad') || child.textContent.includes('Dolda historiska'))) {
      return;
    }

    const txt = el.textContent.trim();
    if (txt && (txt.includes('Åtkomst Begränsad') || txt.includes('Dolda historiska'))) {
      if (el.querySelector('.redacted-warning') || el.classList.contains('redacted-warning')) return;
      const warn = document.createElement('span');
      warn.className = 'redacted-warning';
      warn.insertAdjacentHTML('afterbegin', '<i class="fa-solid fa-lock" style="margin-right: 5px;"></i>');
      warn.append(txt.replace(/[\[\]]/g, '').replace(/\s+(kvm|m²|kr|ha|st)\s*$/i, ''));
      el.replaceChildren(warn);
    }
  });
}
