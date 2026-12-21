const figures = [...document.querySelectorAll('.table figure')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Перегляд фото ---------- */

const viewer = document.querySelector('.viewer');
const viewerImg = viewer.querySelector('img');
const viewerCaption = viewer.querySelector('.viewer-caption');
let current = 0;

function show(index) {
  current = (index + figures.length) % figures.length;
  const figure = figures[current];
  const thumb = figure.querySelector('img');
  const full = figure.querySelector('a').href;

  // Мініатюра вже завантажена, тож показуємо її, доки вантажиться велике фото.
  viewerImg.src = thumb.src;
  viewerImg.alt = thumb.alt;
  const loader = new Image();
  loader.onload = () => { if (figures[current] === figure) viewerImg.src = full; };
  loader.src = full;

  const [title, place] = [...figure.querySelector('figcaption').childNodes].map((n) => n.textContent.trim());
  viewerCaption.textContent = `${current + 1} з ${figures.length}. ${title}${place ? ` — ${place}` : ''}`;
}

function openViewer(index) {
  show(index);
  viewer.showModal();
  document.documentElement.style.overflow = 'hidden';
}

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

/* ---------- Два ряди: під час скролу верхній їде вліво, нижній управо ---------- */

const table = document.querySelector('.table');
const iris = document.querySelector('.iris');
const DIRECTION = [-1, 1]; // верхній ряд, нижній ряд

// Непарні фото йдуть у верхній ряд, парні — у нижній. Копії потрібні,
// щоб ряд був довшим за екран і повторювався без кінця.
const rows = DIRECTION.map((direction, r) => {
  const originals = figures.filter((_, i) => i % 2 === r);
  const copies = Math.max(2, Math.ceil(14 / originals.length));
  const cards = [];
  for (let n = 0; n < copies; n++) {
    originals.forEach((figure, k) => {
      let el = figure;
      if (n > 0) {
        el = figure.cloneNode(true);
        el.setAttribute('aria-hidden', 'true');
        el.querySelector('a').tabIndex = -1;
        table.append(el);
      }
      const jitter = Math.abs(Math.sin((k + 1) * 12.99 + r * 4.1));
      cards.push({
        el, figure, x: 0, w: 0, y: 0,
        ratio: Number(figure.style.getPropertyValue('--r')) || 1.5,
        size: 0.8 + jitter * 0.2, // трохи різна висота, щоб ряд не був стрічкою
        shift: (k * 0.62 + r * 0.3) % 1, // місце по вертикалі у вільному просторі ряду
      });
    });
  }
  return { direction, cards, length: 0, maxW: 0 };
});

let position = 0; // де ряди зараз
let target = 0; // куди вони їдуть
let frame = 0;
let drag = null;
let dragged = false; // щоб перетягування не відкривало фото

const wrap = (value, size) => ((value % size) + size) % size;

function draw() {
  for (const row of rows) {
    for (const c of row.cards) {
      // Фото, що зникло за краєм, з’являється з протилежного боку.
      const x = wrap(c.x + position * row.direction + row.maxW, row.length) - row.maxW;
      c.el.style.transform = `translate3d(${x}px, ${c.y}px, 0)`;
    }
  }
  iris.style.transform = `rotate(${position * 0.15}deg)`;
}

function layout() {
  const { clientWidth: vw, clientHeight: vh } = table;
  const gap = Math.max(12, Math.min(vw * 0.02, 32));
  const rowH = (vh - gap) / 2;
  rows.forEach((row, r) => {
    let x = 0;
    row.maxW = 0;
    for (const c of row.cards) {
      const h = Math.min(rowH * c.size, (vw * 0.78) / c.ratio);
      c.w = h * c.ratio;
      c.x = x;
      c.y = r * (rowH + gap) + (rowH - h) * c.shift;
      c.el.style.width = `${c.w}px`;
      c.el.style.height = `${h}px`;
      x += c.w + gap;
      row.maxW = Math.max(row.maxW, c.w);
    }
    row.length = x;
  });
  draw();
}

function step() {
  position += (target - position) * 0.12;
  if (Math.abs(target - position) < 0.3) position = target;
  draw();
  frame = position === target ? 0 : requestAnimationFrame(step);
}

function moveTo(value, instant = reducedMotion.matches) {
  target = value;
  if (instant) {
    position = target;
    draw();
  } else if (!frame) {
    frame = requestAnimationFrame(step);
  }
}

window.addEventListener('wheel', (e) => {
  if (e.ctrlKey || viewer.open) return; // ctrl + коліщатко — масштаб сторінки
  e.preventDefault();
  const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  moveTo(target + delta * (e.deltaMode === 1 ? 20 : 1));
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (viewer.open || e.metaKey || e.ctrlKey || e.altKey) return;
  const way = { ArrowDown: 1, ArrowRight: 1, PageDown: 3, ' ': 3, ArrowUp: -1, ArrowLeft: -1, PageUp: -3 }[e.key];
  if (!way) return;
  e.preventDefault();
  moveTo(target + way * 160);
});

/* Палець або миша: рух угору-вниз — це скрол, рух убік тягне ряд за собою. */
table.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.isPrimary) return;
  dragged = false;
  target = position;
  const top = e.clientY - table.getBoundingClientRect().top < table.clientHeight / 2;
  drag = {
    id: e.pointerId, startX: e.clientX, startY: e.clientY, from: position,
    direction: DIRECTION[top ? 0 : 1], vertical: null, last: position, t: e.timeStamp, speed: 0,
  };
});

table.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.startX;
  const dy = e.clientY - drag.startY;
  if (!dragged) {
    if (Math.hypot(dx, dy) < 6) return;
    dragged = true;
    drag.vertical = Math.abs(dy) > Math.abs(dx);
    table.setPointerCapture(e.pointerId);
    table.classList.add('dragging');
  }
  moveTo(drag.from + (drag.vertical ? -dy * 1.5 : dx * drag.direction), true);
  const ms = Math.max(e.timeStamp - drag.t, 4);
  drag.speed = drag.speed * 0.6 + ((position - drag.last) / ms) * 0.4;
  drag.last = position;
  drag.t = e.timeStamp;
});

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { speed, t } = drag;
  drag = null;
  table.classList.remove('dragging');
  // Якщо палець зупинився перед відпусканням, ряди не ковзають далі.
  if (dragged && e.timeStamp - t < 80 && !reducedMotion.matches) moveTo(position + speed * 260);
}
table.addEventListener('pointerup', endDrag);
table.addEventListener('pointercancel', endDrag);
table.addEventListener('dragstart', (e) => e.preventDefault());

table.addEventListener('click', (e) => {
  const link = e.target.closest('a');
  if (!link) return;
  if (dragged) { e.preventDefault(); return; }
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  const card = rows.flatMap((row) => row.cards).find((c) => c.el === link.parentElement);
  openViewer(figures.indexOf(card.figure));
});

// Клавіша Tab: підсунути фото у фокусі на середину екрана.
table.addEventListener('focusin', (e) => {
  if (!e.target.matches(':focus-visible')) return;
  for (const row of rows) {
    const c = row.cards.find((card) => card.el === e.target.parentElement);
    if (c) moveTo((table.clientWidth / 2 - c.w / 2 - c.x) * row.direction, true);
  }
});

new ResizeObserver(layout).observe(table);
moveTo(220); // короткий рух на старті показує, як їдуть ряди
