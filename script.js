const figures = [...document.querySelectorAll('.table figure')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Перегляд фото ---------- */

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

  viewerCaption.textContent = `${current + 1} of ${figures.length}. ${figure.querySelector('figcaption').textContent}`;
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

/* ---------- Меню ---------- */

const menu = document.querySelector('.menu');
const menuButton = document.querySelector('.menu-button');
const menuLabel = menuButton.querySelector('span');
const menuPhoto = menu.querySelector('.menu-photo');
const behindMenu = document.querySelectorAll('.top, .hero');
let menuOpen = false;

function toggleMenu(open) {
  menuOpen = open;
  menu.classList.toggle('open', open);
  menu.inert = !open;
  behindMenu.forEach((el) => { el.inert = open; });
  menuButton.setAttribute('aria-expanded', open);
  menuLabel.textContent = open ? 'Close' : 'Menu';
  if (open) preview(0);
}

function preview(index) {
  const { dataset, src } = figures[index].querySelector('img');
  menuPhoto.src = dataset.color || src;
}

figures.forEach((figure, i) => {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = figure.querySelector('a').href;
  link.textContent = figure.querySelector('figcaption').textContent;
  link.addEventListener('pointerenter', () => preview(i));
  link.addEventListener('focus', () => preview(i));
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    openViewer(i);
  });
  item.append(link);
  menu.querySelector('.menu-list').append(item);
});

menuButton.hidden = false;
menuButton.addEventListener('click', () => toggleMenu(!menuOpen));
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !menuOpen || viewer.open) return;
  toggleMenu(false);
  menuButton.focus();
});

/* ---------- Рух фото під час скролу ----------
   Ряди:    верхній їде вліво, нижній управо.
   Колонки: перша їде вгору, друга вниз, і так далі.
   Тригер:  поворот екрана (горизонтально — ряди, вертикально — колонки),
            а на телефоні ще й напрям свайпу: вбік — ряди, вгору чи вниз — колонки. */

const MORPH_MS = 900;
const SPREAD_MS = 1100; // розліт одного фото зі стосу
const SPREAD_STEP = 22; // затримка між сусідніми фото
const DEVELOP_STEP = 110; // пауза між фото, що проявляються на телефоні
const DROP_STEP = 45; // пауза між відбитками, що падають на стос

const table = document.querySelector('.table');
const iris = document.querySelector('.iris');
const portrait = matchMedia('(orientation: portrait)');
const touch = matchMedia('(hover: none), (pointer: coarse)'); // деякі телефони заявляють, що мають hover

// Копії потрібні, щоб ряди й колонки були довшими за екран і повторювалися без кінця.
const copies = Math.max(2, Math.ceil(28 / figures.length));
const cards = [];
for (let n = 0; n < copies; n++) {
  figures.forEach((figure, i) => {
    let el = figure;
    if (n > 0) {
      el = figure.cloneNode(true);
      el.setAttribute('aria-hidden', 'true');
      el.querySelector('a').tabIndex = -1;
      table.append(el);
    }
    const k = Math.floor(i / 2);
    const r = i % 2;
    cards.push({
      el, figure,
      ratio: Number(figure.style.getPropertyValue('--r')) || 1.5,
      size: 0.8 + Math.abs(Math.sin((k + 1) * 12.99 + r * 4.1)) * 0.2, // трохи різна висота в ряду
      shift: (k * 0.62 + r * 0.3) % 1, // місце по вертикалі у вільному просторі ряду
      inRow: null, inColumn: null, // розмір і місце в кожному з двох станів
      pile: null, // місце в стосі на початку
      order: i, tilt: Math.sin(i * 7.3 + 1) * 9, dx: Math.sin(i * 3.7) * 0.07, dy: Math.cos(i * 5.1) * 0.06,
    });
  });
}

let position = 0; // скільки прогорнуто
let target = 0; // куди їдемо
let columns = portrait.matches; // поточний стан: ряди чи колонки
let morph = columns ? 1 : 0; // 0 — ряди, 1 — колонки, між ними — перехід
let lastTime = 0;
let frame = 0;
let intro = 'pile'; // стос відбитків: 'pile' → час початку розльоту → null
let lit = null; // фото, якого торкається палець
let litTimer = 0;
let drag = null;
let dragged = false; // щоб перетягування не відкривало фото
let pressed = null; // де натиснули кнопку миші

const wrap = (value, size) => ((value % size) + size) % size;
const mix = (a, b, t) => a + (b - a) * t;

// Фото, що зникло за краєм, з’являється з протилежного боку.
const travel = (slot) => wrap(slot.start + position * slot.line.direction + slot.line.max, slot.line.length) - slot.line.max;

// Наскільки фото вже відлетіло від стосу: 0 — лежить, 1 — на своєму місці. Верхні летять першими.
function spread({ order }) {
  if (intro === 'pile') return 0;
  const p = (performance.now() - intro - (figures.length - 1 - order) * SPREAD_STEP) / SPREAD_MS;
  return 1 - (1 - Math.min(Math.max(p, 0), 1)) ** 4;
}

function endPile() {
  intro = null;
  cards.forEach((c) => { c.el.style.rotate = ''; });
}

function draw(resize = false) {
  const t = morph * morph * (3 - 2 * morph);
  for (const card of cards) {
    const { el, pile, inRow: a, inColumn: b } = card;
    let x = mix(travel(a), b.side, t);
    let y = mix(a.side, travel(b), t);
    let w = mix(a.w, b.w, t);
    let h = mix(a.h, b.h, t);
    if (intro) {
      const out = spread(card);
      x = mix(pile.x, x, out);
      y = mix(pile.y, y, out);
      w = mix(pile.w, w, out);
      h = mix(pile.h, h, out);
      el.style.rotate = `${card.tilt * (1 - out)}deg`;
    }
    el.style.translate = `${x}px ${y}px`; // не transform: масштаб при наведенні задає CSS
    if (resize) {
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
    }
  }
  iris.style.transform = `rotate(${position * 0.15}deg)`;
}

function layout() {
  const { clientWidth: vw, clientHeight: vh } = table;
  const gap = Math.max(12, Math.min(vw * 0.02, 32));

  // Лінія — це один ряд або одна колонка; парні й непарні рухаються назустріч.
  const line = (_, i) => ({ direction: i % 2 ? 1 : -1, length: 0, max: 0 });
  const place = (to, size, slot) => {
    const placed = { ...slot, line: to, start: to.length };
    to.length += size + gap;
    to.max = Math.max(to.max, size);
    return placed;
  };

  const rowCount = vh > vw * 1.2 ? 3 : 2; // на вузькому високому екрані два ряди лишали б порожнечу
  const rows = Array.from({ length: rowCount }, line);
  const rowH = (vh - gap * (rowCount - 1)) / rowCount;
  cards.forEach((c, i) => {
    const row = i % rowCount;
    const h = Math.min(rowH * c.size, (vw * 0.78) / c.ratio);
    const w = h * c.ratio;
    c.inRow = place(rows[row], w, { w, h, side: row * (rowH + gap) + (rowH - h) * c.shift });
  });

  const count = vw >= 640 && vw > vh ? 4 : 2;
  const edge = parseFloat(getComputedStyle(document.querySelector('.top')).paddingLeft);
  const cols = Array.from({ length: count }, line);
  const w = (vw - edge * 2 - gap * (count - 1)) / count;
  cards.forEach((c, i) => {
    const col = i % count;
    const h = w / c.ratio;
    c.inColumn = place(cols[col], h, { w, h, side: edge + col * (w + gap) });
  });
  const side = Math.min(vw, vh) * 0.6;
  for (const c of cards) {
    const h = (side / Math.sqrt(c.ratio)) * 0.85;
    const w = h * c.ratio;
    c.pile = { w, h, x: (vw - w) / 2 + c.dx * side, y: (vh - h) / 2 + c.dy * side };
  }

  // При наведенні крайні ряди й колонки ростуть до середини, щоб край полотна не обрізав фото.
  cards.forEach((c, i) => {
    c.el.style.transformOrigin = columns ? `${((i % count) / (count - 1)) * 100}% 50%` : `50% ${((i % rowCount) / (rowCount - 1)) * 100}%`;
  });
  draw(true);
}

function run() {
  if (frame) return;
  lastTime = performance.now();
  frame = requestAnimationFrame(step);
}

function step(now) {
  const dt = Math.min(Math.max(now - lastTime, 0), 50);
  lastTime = now;
  position += (target - position) * (1 - Math.exp(-dt / 130));
  if (Math.abs(target - position) < 0.3) position = target;

  const goal = columns ? 1 : 0;
  const morphing = morph !== goal;
  if (morphing) {
    const part = reducedMotion.matches ? 1 : dt / MORPH_MS;
    morph = goal ? Math.min(1, morph + part) : Math.max(0, morph - part);
  }
  draw(morphing || intro !== null);
  if (intro !== null && intro !== 'pile' && spread({ order: 0 }) === 1) {
    endPile();
    table.classList.remove('intro');
  }
  table.classList.toggle('moving', Math.abs(target - position) > 6 || morph !== goal || intro !== null);
  frame = position === target && morph === goal && intro === null ? 0 : requestAnimationFrame(step);
}

function moveTo(value, instant = reducedMotion.matches) {
  target = value;
  if (instant) {
    position = target;
    draw();
  } else {
    run();
  }
}

window.addEventListener('wheel', (e) => {
  if (e.ctrlKey || viewer.open || menuOpen) return; // ctrl + коліщатко — масштаб сторінки
  e.preventDefault();
  const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  moveTo(target + delta * (e.deltaMode === 1 ? 20 : 1));
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (viewer.open || menuOpen || e.metaKey || e.ctrlKey || e.altKey) return;
  const way = { ArrowDown: 1, ArrowRight: 1, PageDown: 3, ' ': 3, ArrowUp: -1, ArrowLeft: -1, PageUp: -3 }[e.key];
  if (!way || (e.key === ' ' && e.target.closest('button'))) return;
  e.preventDefault();
  moveTo(target + way * 160);
});

/* Дотик: фото під пальцем стає кольоровим і згасає трохи згодом після відпускання. */
function light(figure) {
  clearTimeout(litTimer);
  if (lit !== figure) lit?.classList.remove('lit');
  lit = figure;
  lit?.classList.add('lit');
}
table.addEventListener('contextmenu', (e) => {
  if (lit) e.preventDefault(); // довге утримання показує колір, а не меню браузера
});

function setColumns(value) {
  if (columns === value) return;
  columns = value;
  layout();
  run();
}

/* Палець: напрям свайпу вибирає ряди чи колонки, а фото під пальцем їде за ним. */
table.addEventListener('pointerdown', (e) => {
  dragged = false;
  pressed = [e.clientX, e.clientY];
  if (e.pointerType === 'mouse' || !e.isPrimary) return; // мишею лише скрол
  light(e.target.closest('figure'));
  target = position;
  drag = {
    id: e.pointerId, startX: e.clientX, startY: e.clientY, from: position,
    figure: e.target.closest('figure'), direction: -1, last: position, t: e.timeStamp, speed: 0,
  };
});

table.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.startX;
  const dy = e.clientY - drag.startY;
  if (!dragged) {
    if (Math.hypot(dx, dy) < 9) return;
    dragged = true;
    setColumns(Math.abs(dy) > Math.abs(dx));
    const card = cards.find((c) => c.el === drag.figure);
    if (card) drag.direction = (columns ? card.inColumn : card.inRow).line.direction;
    table.setPointerCapture(e.pointerId);
    table.classList.add('dragging');
  }
  moveTo(drag.from + (columns ? dy : dx) * drag.direction, true);
  const ms = Math.max(e.timeStamp - drag.t, 4);
  drag.speed = drag.speed * 0.6 + ((position - drag.last) / ms) * 0.4;
  drag.last = position;
  drag.t = e.timeStamp;
});

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  litTimer = setTimeout(light, 900, null);
  const { speed, t } = drag;
  drag = null;
  table.classList.remove('dragging');
  // Якщо палець зупинився перед відпусканням, ряди не ковзають далі.
  if (dragged && e.timeStamp - t < 80 && !reducedMotion.matches) moveTo(position + speed * 260);
}
table.addEventListener('pointerup', endDrag);
table.addEventListener('pointercancel', endDrag);
table.addEventListener('dragstart', (e) => e.preventDefault());

/* ---------- Початок ----------
   Комп’ютер: стос. Кольорові фото падають на купку, розлітаються на місця й сіріють.
   Телефон: проявлення. Фото проступають одне за одним, на мить стають кольоровими й сіріють.
   Перший скрол, свайп чи клавіша одразу завершує початок. */

// Кольорова версія лежить поверх сірої. Після початку проявляється при наведенні
// або, на телефоні, під пальцем.
function addColor(el) {
  const grey = el.querySelector('img');
  if (!grey.dataset.color) return grey.decode();
  const color = new Image();
  color.className = 'color';
  color.alt = '';
  color.src = grey.dataset.color;
  return Promise.all([grey.decode(), color.decode()]).then(() => grey.after(color));
}

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

function scatter() {
  if (intro !== 'pile') return;
  cards.forEach((c) => c.el.classList.add('down'));
  table.classList.add('scatter');
  intro = performance.now();
  moveTo(target + 220); // разом із розльотом ряди трохи рушають: видно, що їх можна гортати
}

function endDevelop() {
  table.classList.remove('developing', 'bloom');
}

async function develop(loaded, tooLong) {
  endPile();
  table.classList.add('developing', 'ready');
  draw(true);
  const developing = () => table.classList.contains('developing');

  const box = table.getBoundingClientRect();
  const seen = [];
  for (const c of cards) {
    const r = c.el.getBoundingClientRect();
    const onScreen = r.bottom > box.top && r.top < box.bottom && r.right > box.left && r.left < box.right;
    if (onScreen) seen.push({ c, along: r.top + r.left * 0.6 });
    else c.el.classList.add('shown');
  }
  seen.sort((a, b) => a.along - b.along);
  for (const { c } of seen) {
    await Promise.race([loaded[c.order], tooLong]);
    c.el.classList.add('shown');
    if (developing()) await pause(DEVELOP_STEP);
  }
  if (developing()) await pause(850);
  if (developing()) table.classList.add('bloom');
  if (developing()) await pause(850);
  table.classList.remove('bloom');
  if (!developing()) return;
  await pause(400);
  if (!developing()) return;
  endDevelop();
  moveTo(target + 160); // легкий рух: видно, що фото можна гортати
}

async function playIntro() {
  const loaded = figures.map((_, i) => Promise.all(
    cards.filter((c) => c.order === i).map((c) => addColor(c.el)),
  ).catch(() => {}));

  if (reducedMotion.matches) {
    endPile();
    table.classList.add('ready');
    draw(true);
    return;
  }
  const tooLong = pause(2500); // на повільному зв’язку не чекаємо всіх
  const develops = touch.matches;
  for (const type of ['wheel', 'touchmove', 'keydown']) {
    window.addEventListener(type, develops ? endDevelop : scatter, { once: true, passive: true });
  }
  if (develops) {
    develop(loaded, tooLong);
    return;
  }
  table.classList.add('ready', 'intro');
  for (let i = 0; i < figures.length && intro === 'pile'; i++) {
    await Promise.race([loaded[i], tooLong]);
    cards.filter((c) => c.order === i).forEach((c) => c.el.classList.add('down'));
    await pause(DROP_STEP);
  }
  await pause(300);
  scatter();
}

table.addEventListener('pointermove', (e) => {
  const figure = e.pointerType === 'mouse' && !drag && e.target.closest('figure');
  if (!figure) return;
  const box = figure.getBoundingClientRect();
  figure.style.setProperty('--look-x', `${(0.5 - (e.clientX - box.left) / box.width) * 9}%`);
  figure.style.setProperty('--look-y', `${(0.5 - (e.clientY - box.top) / box.height) * 9}%`);
});

table.addEventListener('click', (e) => {
  const link = e.target.closest('a');
  if (!link) return;
  // e.detail === 0 — натиснуто клавішею Enter
  const slid = e.detail > 0 && pressed && Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) > 10;
  if (dragged || slid) { e.preventDefault(); return; }
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  const card = cards.find((c) => c.el === link.parentElement);
  openViewer(figures.indexOf(card.figure));
});

// Клавіша Tab: підсунути фото у фокусі на середину екрана.
table.addEventListener('focusin', (e) => {
  // Після закриття перегляду фокус повертається на фото: ряди при цьому не рухаємо.
  if (viewing || !e.target.matches(':focus-visible')) return;
  const c = cards.find((card) => card.el === e.target.parentElement);
  const slot = columns ? c.inColumn : c.inRow;
  const middle = columns ? (table.clientHeight - slot.h) / 2 : (table.clientWidth - slot.w) / 2;
  moveTo((middle - slot.start) * slot.line.direction, true);
});

portrait.addEventListener('change', () => {
  drag = null;
  light(null);
  table.classList.remove('dragging');
  setColumns(portrait.matches);
});

layout();
new ResizeObserver(layout).observe(table);
playIntro();
