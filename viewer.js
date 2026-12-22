// Перегляд фото на весь екран. Спільний для головної та каталогу на work.html.
let figures = [...document.querySelectorAll('.table figure, .catalog figure')]; // фото, які гортає перегляд

const viewer = document.querySelector('.viewer');
const viewerImg = viewer.querySelector('img');
const viewerCaption = viewer.querySelector('.viewer-caption');
let current = 0;
let viewing = false;

function show(index) {
  current = (index + figures.length) % figures.length;
  const figure = figures[current];
  const thumb = figure.querySelector('img');
  const full = figure.querySelector('a').href;

  // Мініатюра вже завантажена, тож показуємо її, доки вантажиться велике фото.
  viewerImg.src = thumb.dataset.color || thumb.src;
  viewerImg.alt = thumb.alt;
  const loader = new Image();
  loader.onload = () => { if (figures[current] === figure) viewerImg.src = full; };
  loader.src = full;

  viewerCaption.textContent = [`${current + 1} ${say('av', 'of')} ${figures.length}`, figure.querySelector('figcaption').textContent].filter(Boolean).join('. ');
}

function openViewer(index) {
  show(index);
  viewing = true;
  viewer.showModal();
  document.documentElement.style.overflow = 'hidden';
}

viewer.addEventListener('close', () => {
  viewing = false;
  document.documentElement.style.overflow = '';
});
viewer.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.dataset.go) show(current + Number(button.dataset.go));
  else viewer.close();
});
viewer.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') show(current - 1);
  if (e.key === 'ArrowRight') show(current + 1);
});

let swipe = null;
viewerImg.addEventListener('touchstart', (e) => {
  swipe = e.touches.length === 1 ? e.touches[0].clientX : null;
}, { passive: true });
viewerImg.addEventListener('touchend', (e) => {
  if (swipe === null || (window.visualViewport?.scale ?? 1) > 1) return;
  const dx = e.changedTouches[0].clientX - swipe;
  if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
});
