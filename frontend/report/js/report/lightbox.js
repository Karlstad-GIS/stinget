import { createEl } from './utils.js';

export function openImageLightbox(imageSrc, captionText = '') {
  let lightbox = document.getElementById('report-image-lightbox');
  if (!lightbox) {
    lightbox = createEl('div', { id: 'report-image-lightbox', class: 'image-lightbox-modal' });
    const backdrop = createEl('div', { class: 'lightbox-backdrop' });
    const content = createEl('div', { class: 'lightbox-content' });
    const closeBtn = createEl('button', { class: 'lightbox-close', text: '✕' });
    const img = createEl('img', { class: 'lightbox-image' });
    const cap = createEl('div', { class: 'lightbox-caption' });

    content.append(closeBtn, img, cap);
    lightbox.append(backdrop, content);
    document.body.appendChild(lightbox);

    const closeLightbox = () => lightbox.classList.remove('active');
    backdrop.addEventListener('click', closeLightbox);
    closeBtn.addEventListener('click', closeLightbox);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && lightbox.classList.contains('active')) closeLightbox();
    });
  }

  const imgEl = lightbox.querySelector('.lightbox-image');
  const capEl = lightbox.querySelector('.lightbox-caption');
  imgEl.src = imageSrc;
  capEl.textContent = captionText || '';
  lightbox.classList.add('active');
}
