let printing = false;
let initialized = false;
let undo = [];

const $$ = (sel) => [...document.querySelectorAll(sel)];

function prepare() {
  if (printing) return;
  printing = true;
  const body = document.body;
  body.classList.add('is-printing');

  $$('details:not([open])').forEach(d => {
    d.open = true;
    undo.push(() => { d.open = false; });
  });

  $$('.inspector-workspace').forEach(w => w._renderAllForPrint && undo.push(w._renderAllForPrint()));

  $$('img[data-src]').forEach(img => { img.src = img.dataset.src; img.removeAttribute('data-src'); });

  $$('.report-map-viewport').forEach(v => {
    const { width, height } = v.style;
    v.style.width = '600px';
    v.style.height = '260px';
    undo.push(() => { v.style.width = width; v.style.height = height; });
    v._olMap?.updateSize();
  });
}

function restore() {
  if (!printing) return;
  printing = false;
  undo.reverse().forEach(fn => fn());
  undo = [];
  document.body.classList.remove('is-printing');
  $$('.report-map-viewport').forEach(v => v._olMap?.updateSize());
}

function mapsReady(timeoutMs = 4000) {
  const maps = $$('.report-map-viewport').map(v => v._olMap).filter(Boolean);
  const done = maps.map(map => new Promise(resolve => { map.once('rendercomplete', resolve); map.renderSync(); }));
  return Promise.race([Promise.all(done), new Promise(resolve => setTimeout(resolve, timeoutMs))]);
}

export async function printReport() {
  prepare();
  await mapsReady();
  window.print();
}

export function initPrint() {
  if (initialized) return;
  initialized = true;
  window.addEventListener('beforeprint', prepare);
  window.addEventListener('afterprint', restore);
  document.getElementById('print-btn')?.addEventListener('click', printReport);
}
