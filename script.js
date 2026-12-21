const figures = [...document.querySelectorAll('.grid figure')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Перегляд фото ---------- */

const viewer = document.querySelector('.viewer');
const viewerImg = viewer.querySelector('img');
const viewerCaption = viewer.querySelector('.viewer-caption');
let current = 0;

const visible = () => figures.filter((f) => !f.hidden);

function show(index) {
  const list = visible();
  current = (index + list.length) % list.length;
  const figure = list[current];
  const thumb = figure.querySelector('img');
  const full = figure.querySelector('a').href;

  // Мініатюра вже завантажена, тож показуємо її, доки вантажиться велике фото.
  viewerImg.src = thumb.src;
  viewerImg.alt = thumb.alt;
  const loader = new Image();
  loader.onload = () => { if (visible()[current] === figure) viewerImg.src = full; };
  loader.src = full;

  const [title, place] = [...figure.querySelector('figcaption').childNodes].map((n) => n.textContent.trim());
  viewerCaption.textContent = `${current + 1} з ${list.length}. ${title}${place ? ` — ${place}` : ''}`;
}

function openViewer(figure) {
  show(visible().indexOf(figure));
  viewer.showModal();
  document.documentElement.style.overflow = 'hidden';
}

figures.forEach((figure) => {
  figure.querySelector('a').addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    openViewer(figure);
  });
});

viewer.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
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

/* ---------- Фільтри ---------- */

const filters = document.querySelector('.filters');
filters.hidden = false;
filters.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  filters.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === button));
  applyFilter(button.dataset.filter);
});

function applyFilter(cat) {
  figures.forEach((f) => { f.hidden = Boolean(cat) && f.dataset.cat !== cat; });
}

/* ---------- Полотно: фото на нескінченному столі ---------- */

const table = document.querySelector('.table');
const iris = document.querySelector('.iris');
const CELL_W = 520;
const CELL_H = 430;

const cards = figures.slice(0, 20).map((figure, i, all) => {
  const cols = Math.ceil(Math.sqrt(all.length));
  const rows = Math.ceil(all.length / cols);
  const row = Math.floor(i / cols);
  const inRow = row === rows - 1 ? all.length - row * cols : cols;
  // Сталий «безлад»: та сама розкладка при кожному відкритті.
  const jitter = (n) => { const s = Math.sin((i + 1) * n) * 43758.5453; return s - Math.floor(s); };

  const ratio = Number(figure.style.getPropertyValue('--r')) || 1.5;
  const w = Math.sqrt(ratio * 145000) * (0.85 + jitter(12.99) * 0.4);
  const card = {
    figure, w, h: w / ratio,
    x: ((i % cols) + (row % 2) * 0.45) * (cols / inRow) * CELL_W + jitter(78.23) * 150,
    y: row * CELL_H + ((i % cols) % 2) * 130 + jitter(39.34) * 90,
    worldW: cols * CELL_W, worldH: rows * CELL_H,
  };

  const el = document.createElement('div');
  el.className = 'card';
  const img = document.createElement('img');
  img.src = figure.querySelector('img').src;
  img.alt = '';
  const label = document.createElement('span');
  label.textContent = figure.querySelector('figcaption').firstChild.textContent.trim();
  el.append(img, label);
  table.append(el);
  card.el = el;
  return card;
});

const pan = { x: 0, y: 0, vx: 0, vy: 0 };
const maxW = Math.max(...cards.map((c) => c.w));
const maxH = Math.max(...cards.map((c) => c.h));
let scale = 1;
let drag = null;
let frame = 0;

const wrap = (value, size) => ((value % size) + size) % size;

function draw() {
  for (const c of cards) {
    // Фото, що зникло за краєм, з’являється з протилежного боку.
    const x = wrap(c.x * scale + pan.x + maxW * scale, c.worldW * scale) - maxW * scale;
    const y = wrap(c.y * scale + pan.y + maxH * scale, c.worldH * scale) - maxH * scale;
    c.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }
  iris.style.transform = `rotate(${(pan.x + pan.y) * 0.15}deg)`;
}

function layout() {
  const { worldW, worldH } = cards[0];
  const { clientWidth: vw, clientHeight: vh } = table;
  // Світ має бути більшим за екран плюс одне фото, інакше буде видно стрибок.
  scale = Math.max(vw < 760 ? 0.6 : 0.85, vw / (worldW - maxW), vh / (worldH - maxH));
  for (const c of cards) {
    c.el.style.width = `${c.w * scale}px`;
    c.el.style.height = `${c.h * scale}px`;
  }
  draw();
}

function glide() {
  pan.x += pan.vx;
  pan.y += pan.vy;
  pan.vx *= 0.95;
  pan.vy *= 0.95;
  draw();
  frame = Math.hypot(pan.vx, pan.vy) > 0.1 ? requestAnimationFrame(glide) : 0;
}

function startGlide(vx, vy) {
  if (reducedMotion.matches) return;
  pan.vx = vx;
  pan.vy = vy;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(glide);
}

table.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.isPrimary) return;
  cancelAnimationFrame(frame);
  drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, vx: 0, vy: 0, moved: false };
});

table.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
    drag.moved = true;
    table.setPointerCapture(e.pointerId);
    table.classList.add('dragging');
  }
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  const frames = Math.max((e.timeStamp - drag.t) / 16.7, 0.5);
  drag.vx = drag.vx * 0.6 + (dx / frames) * 0.4;
  drag.vy = drag.vy * 0.6 + (dy / frames) * 0.4;
  Object.assign(drag, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  pan.x += dx;
  pan.y += dy;
  draw();
});

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { moved, vx, vy, t } = drag;
  drag = null;
  table.classList.remove('dragging');
  if (moved) {
    // Якщо палець зупинився перед відпусканням, полотно не ковзає далі.
    if (e.timeStamp - t < 80) startGlide(vx, vy);
    return;
  }
  if (e.type !== 'pointerup') return;
  const card = cards.find((c) => c.el === e.target.closest('.card'));
  if (!card) return;
  if (card.figure.hidden) filters.querySelector('[data-filter=""]').click();
  openViewer(card.figure);
}
table.addEventListener('pointerup', endDrag);
table.addEventListener('pointercancel', endDrag);

new ResizeObserver(layout).observe(table);
startGlide(-9, -4); // короткий рух на старті підказує, що полотно можна тягнути
