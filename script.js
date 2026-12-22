const photos = [...document.querySelectorAll('.table figure')]; // усі фото
let figures = photos; // фото обраної теми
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

  viewerCaption.textContent = [`${current + 1} of ${figures.length}`, figure.querySelector('figcaption').textContent].filter(Boolean).join('. ');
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
const behindMenu = document.querySelectorAll('.top, .hero, .foot');
let menuOpen = false;

function toggleMenu(open) {
  menuOpen = open;
  menu.classList.toggle('open', open);
  menu.inert = !open;
  behindMenu.forEach((el) => { el.inert = open; });
  menuButton.setAttribute('aria-expanded', open);
  menuLabel.textContent = open ? 'Close' : 'Menu';
  markMenu();
  if (open) {
    openPanel('work');
    menu.scrollTop = 0;
  }
}

const panelButtons = [...menu.querySelectorAll('.menu-list > li > button')];

// Відкритий завжди один розділ.
function openPanel(id) {
  for (const button of panelButtons) {
    const on = button.getAttribute('aria-controls') === id;
    button.setAttribute('aria-expanded', on);
    document.getElementById(button.getAttribute('aria-controls')).hidden = !on;
  }
}
for (const button of panelButtons) {
  button.addEventListener('click', () => {
    openPanel(button.getAttribute('aria-controls'));
    button.scrollIntoView({ block: 'nearest' }); // на телефоні попередній розділ згортається й зсуває слова
  });
}

// Work: теми беремо з data-theme у фото. Обкладинка теми — її перше фото, для All — останнє з усіх.
const ALL = 'All';
const themeButtons = [ALL, ...new Set(photos.map((f) => f.dataset.theme).filter(Boolean))].map((theme) => {
  const inTheme = photos.filter((f) => theme === ALL || f.dataset.theme === theme);
  const { src, dataset } = inTheme.at(theme === ALL ? -1 : 0).querySelector('img');
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-pressed', theme === ALL);
  for (const [name, file] of [['', src], ['color', dataset.color]]) {
    if (!file) continue;
    const cover = new Image();
    cover.className = name;
    cover.alt = '';
    cover.loading = 'lazy';
    cover.src = file;
    button.append(cover);
  }
  const label = document.createElement('span');
  label.textContent = theme;
  const count = document.createElement('small');
  count.textContent = inTheme.length;
  label.append(' ', count);
  button.append(label);
  button.addEventListener('click', () => {
    for (const other of themeButtons) other.setAttribute('aria-pressed', other === button);
    figures = inTheme;
    deal();
    layout();
    toggleMenu(false);
    menuButton.focus();
  });
  item.append(button);
  menu.querySelector('.themes').append(item);
  return button;
});

menu.inert = true;
menuButton.hidden = false;
menuButton.addEventListener('click', () => toggleMenu(!menuOpen));
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !menuOpen || viewer.open) return;
  toggleMenu(false);
  menuButton.focus();
});

/* ---------- Рух фото під час скролу ----------
   Вгору-вниз: фото розкидані хаотично. Великі ближче й швидші, малі далі й повільніші,
               тому під час скролу вони перекривають одне одного.
   Вбік:       рівні ряди, сусідні їдуть назустріч.
   Стан вибирає напрям скролу чи свайпу, а на телефоні ще й поворот екрана. */

const SLOWEST = 0.6; // швидкість найдальшого фото відносно скролу
const FASTEST = 1.5; // швидкість найближчого
const HAZE = 0.5; // виразність найдальшого фото: 1 — без серпанку
const BLEED = 0.45; // яка частина фото може ховатися за лівим чи правим краєм екрана
const MORPH_MS = 900;

const table = document.querySelector('.table');
const iris = document.querySelector('.iris');
const topbar = document.querySelector('.top');
const portrait = matchMedia('(orientation: portrait)');
const touch = matchMedia('(hover: none), (pointer: coarse)'); // деякі телефони заявляють, що мають hover

const mix = (a, b, t) => a + (b - a) * t;

const cards = [];
let looseCount = 0; // скільки карток беруть участь у хаотичній розкладці, решта — лише в рядах

// Роздає картки для обраних фото. Копії потрібні, щоб ряди були довшими за екран
// і повторювалися без кінця, а в малій темі — ще й щоб екран не порожнів.
function deal() {
  for (const { el, figure } of cards) if (el !== figure) el.remove();
  cards.length = 0;
  for (const photo of photos) photo.hidden = !figures.includes(photo);

  const count = figures.length;
  looseCount = count < 5 ? count * Math.ceil(5 / count) : count;
  const laps = Math.max(2, Math.ceil(28 / count));
  for (let i = 0; i < count * laps; i++) {
    const lap = Math.floor(i / count);
    const figure = figures[(i + lap) % count]; // зсув на кожному колі, щоб у ряду не повторювалося те саме фото
    let el = figure;
    if (lap > 0) {
      el = figure.cloneNode(true);
      el.classList.remove('lit');
      el.setAttribute('aria-hidden', 'true');
      el.querySelector('a').tabIndex = -1;
      table.append(el);
    }
    const k = Math.floor(i / 2);
    const r = i % 2;
    const depth = (0.5 + i * 0.6494) % 1; // 0 — далеко, 1 — близько
    const card = {
      el, figure,
      ratio: Number(figure.style.getPropertyValue('--r')) || 1.5,
      size: 0.8 + Math.abs(Math.sin((k + 1) * 12.99 + r * 4.1)) * 0.2, // трохи різна висота в ряду
      shift: (k * 0.62 + r * 0.3) % 1, // місце по вертикалі у вільному просторі ряду
      inRow: null, loose: null, // розмір і місце в кожному з двох станів
      depth: looseCount < 8 ? mix(0.35, 1, depth) : depth, // мало фото — тримаємо їх ближче
    };
    card.clear = mix(HAZE, 1, Math.min(card.depth / 0.75, 1)); // далекі фото світліші, ніби в серпанку
    el.style.setProperty('--z', Math.round(card.depth * 50));
    el.style.setProperty('--depth', card.depth.toFixed(3));
    el.style.setProperty('--clear', card.clear.toFixed(3));
    cards.push(card);
  }
  position = 0;
  target = 0;
  drag = null;
  light(null);

  // Щойно фото завантажилося, читаємо його яскравість для tint(). Кольорові версії
  // вантажимо після чорно-білих, щоб не затримували перший показ.
  const dealt = [...cards];
  Promise.all(dealt.map((c) => c.el.querySelector('img').decode().then(() => {
    readLight(c);
    tint();
  }, () => {}))).then(() => dealt.forEach((c) => addColor(c.el)));
}

let position = 0; // скільки прогорнуто
let target = 0; // куди їдемо
const uprightByDefault = () => portrait.matches || !touch.matches;
let vertical = uprightByDefault(); // поточний стан: хаотично вгору-вниз чи рядами вбік
let morph = vertical ? 1 : 0; // 0 — ряди, 1 — хаотично, між ними — перехід
let lastTime = 0;
let frame = 0;
let lit = null; // фото, якого торкається палець
let litTimer = 0;
let drag = null;
let dragged = false; // щоб перетягування не відкривало фото
let pressed = null; // де натиснули кнопку миші

const wrap = (value, size) => ((value % size) + size) % size;

// Фото, що зникло за краєм, з’являється з протилежного боку.
const travel = (slot) => wrap(slot.start + position * slot.line.direction + slot.line.max, slot.line.length) - slot.line.max;

/* ---------- Написи поверх фото ----------
   Кожна літера й значок окремо стають білими над темним місцем фото і темними над світлим. */

// Розбиває напис на літери, а для програм читання з екрана лишає його цілим.
function letters(el) {
  const whole = document.createElement('span');
  whole.className = 'unseen';
  whole.textContent = el.querySelector('.unseen')?.textContent ?? el.textContent;
  const parts = [...whole.textContent].map((letter) => {
    const span = document.createElement('span');
    span.textContent = letter;
    span.setAttribute('aria-hidden', 'true');
    return span;
  });
  el.replaceChildren(whole, ...parts);
  return parts;
}

// У заголовку логотип стоїть посеред слова, тож розбиваємо лише текст довкола нього.
function titleLetters() {
  const parts = [];
  const walk = document.createTreeWalker(topbar.querySelector('h1 > [aria-hidden]'), NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walk.nextNode()) texts.push(walk.currentNode);
  for (const text of texts) {
    const spans = [...text.data].map((letter) => {
      const span = document.createElement('span');
      span.textContent = letter;
      return span;
    });
    text.replaceWith(...spans);
    parts.push(...spans);
  }
  return parts;
}

const rights = document.querySelector('.rights');
rights.textContent = rights.textContent.replace(/\d{4}/, new Date().getFullYear());

const marks = [
  iris, ...titleLetters(), ...[...document.querySelectorAll('.place, .rights')].flatMap(letters),
  menuButton.querySelector('svg'),
];
const lasting = marks.length; // далі йдуть літери кнопки меню: вони міняються разом із написом
let markBoxes = []; // місця літер на екрані, оновлює layout()
const LIGHTMAP = 32; // сторона зменшеної копії фото, з якої беремо яскравість
const GROUND = 240; // яскравість тла сторінки

const lights = new Map(); // фото → яскравість його клітинок

function readLight(card) {
  if (lights.has(card.figure)) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = LIGHTMAP;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(card.el.querySelector('img'), 0, 0, LIGHTMAP, LIGHTMAP);
  const { data } = pen.getImageData(0, 0, LIGHTMAP, LIGHTMAP);
  lights.set(card.figure, Array.from({ length: LIGHTMAP ** 2 }, (_, i) => data[i * 4]));
}

function markMenu() {
  marks.length = lasting;
  marks.push(...letters(menuLabel));
  measureMarks();
  tint();
}

function measureMarks() {
  // Значок крутиться, тож беремо його середину; для літер вистачає їхніх меж.
  markBoxes = marks.map((el) => {
    el.classList.add('mark');
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, half: el instanceof SVGElement ? el.clientWidth * 0.4 : r.width / 2 };
  });
}

function tint() {
  if (!markBoxes.length) return;
  // Телефон після дотику теж повідомляє про :hover, хоча вигляд фото не змінюється.
  const hovered = !touch.matches && !table.classList.contains('moving') ? table.querySelector('figure:hover') : null;
  const footTop = table.clientHeight - topbar.offsetHeight; // кнопка меню така ж заввишки, як топбар
  const near = [];
  for (const card of cards) {
    if (!lights.has(card.figure)) continue;
    const r = card.el.getBoundingClientRect();
    const underTop = r.top < topbar.offsetHeight && r.bottom > 0;
    const underFoot = r.bottom > footTop && r.top < table.clientHeight;
    if (underTop || underFoot) near.push({ card, r, z: card.el === hovered ? 99 : card.depth });
  }
  near.sort((a, b) => b.z - a.z);
  const lightAt = (x, y) => {
    const hit = near.find(({ r }) => x >= r.left && x < r.right && y >= r.top && y < r.bottom);
    if (!hit) return GROUND;
    const { r, card } = hit;
    const over = card.el === hovered;
    const zoom = over ? 1.12 : 1; // наведений знімок ще й збільшено всередині рамки
    const cell = (from, size) => Math.floor(((from / size - 0.5) / zoom + 0.5) * LIGHTMAP);
    let value = lights.get(card.figure)[cell(y - r.top, r.height) * LIGHTMAP + cell(x - r.left, r.width)];
    if (over) return value * (1 - 0.72 * Math.max(1 - (r.bottom - y) / 125, 0)); // затемнення під підписом
    if (vertical && card.el !== lit) value = mix(GROUND, value, card.clear); // серпанок
    return value;
  };
  marks.forEach((el, i) => {
    const { x, y, half } = markBoxes[i];
    let sum = 0;
    for (const dx of [-0.7, 0, 0.7]) for (const dy of [-6, 0, 6]) sum += lightAt(x + dx * half, y + dy);
    const light = sum / 9;
    // Різні пороги туди й назад, щоб літера не блимала на межі.
    const white = el.classList.contains('white') ? light < 128 : light < 108;
    el.classList.toggle('white', white);
  });
}
for (const type of ['pointerover', 'pointerout', 'transitionend']) table.addEventListener(type, tint);

function draw(resize = false) {
  const t = morph * morph * (3 - 2 * morph);
  for (const card of cards) {
    const { el, inRow: a, loose: b } = card;
    let x = mix(travel(a), b.side, t);
    let y = mix(a.side, travel(b), t);
    let w = mix(a.w, b.w, t);
    let h = mix(a.h, b.h, t);
    el.style.translate = `${x}px ${y}px`; // не transform: масштаб при наведенні задає CSS
    if (resize) {
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
    }
  }
  iris.style.transform = `rotate(${position * 0.15}deg)`;
  tint();
}

function layout() {
  const { clientWidth: vw, clientHeight: vh } = table;
  const gap = Math.max(12, Math.min(vw * 0.02, 32));

  // Лінія — це один ряд; парні й непарні рухаються назустріч.
  const line = (_, i) => ({ direction: i % 2 ? 1 : -1, length: 0, max: 0 });
  const place = (to, size, slot) => {
    const placed = { ...slot, line: to, start: to.length };
    to.length += size + gap;
    to.max = Math.max(to.max, size);
    return placed;
  };

  // Ряди стоять між топбаром і кнопкою меню, а хаотичні фото проїжджають і під ними.
  const top = topbar.offsetHeight;
  const rowsH = vh - top * 2; // знизу стільки ж місця для кнопки меню
  const rowCount = rowsH > vw * 1.2 ? 3 : 2; // на вузькому високому екрані два ряди лишали б порожнечу
  const rows = Array.from({ length: rowCount }, line);
  const rowH = (rowsH - gap * (rowCount - 1)) / rowCount;
  cards.forEach((c, i) => {
    const row = i % rowCount;
    const h = Math.min(rowH * c.size, (vw * 0.78) / c.ratio);
    const w = h * c.ratio;
    c.inRow = place(rows[row], w, { w, h, side: top + row * (rowH + gap) + (rowH - h) * c.shift });
  });

  // Хаотична розкладка: послідовності з золотим перетином дають безлад без великих дірок і куп.
  const phone = vw < 700;
  const unit = Math.sqrt(vw * vh);
  const [small, large] = phone ? [0.22, 0.46] : [0.15, 0.36];
  const few = looseCount < 8;
  const sizes = cards.map((c) => {
    const w = Math.min(mix(small, large, c.depth) * unit * Math.sqrt(c.ratio) * (few ? 1.35 : 1), vw * 0.84);
    return { w, h: w / c.ratio };
  });
  // Довжина кола кожного фото пропорційна його швидкості, тому всі повертаються через однаковий
  // відрізок скролу. Так фото ніколи не збігаються в одну купу й не лишають екран порожнім.
  // Де фото стоїть по ширині: 0 — біля лівого краю, 1 — біля правого. Розтягнуто, щоб крайніх було більше.
  const across = (i) => Math.min(Math.max(((0.02 + i * 0.7321) % 1) * 1.24 - 0.12, 0), 1);
  const speeds = cards.map((c) => mix(SLOWEST, FASTEST, c.depth));
  const round = Math.max(vh * (phone ? 3.3 : 2.5) * (few ? 0.62 : 1), ...sizes.map(({ h }, i) => (vh + h + 200) / speeds[i]));
  cards.forEach((c, i) => {
    const { w, h } = sizes[i];
    const phase = few ? (0.4 + i / looseCount) % 1 : (0.05 + i * 0.618) % 1;
    c.loose = i < looseCount
      ? {
        w, h, side: mix(-BLEED * w, vw - (1 - BLEED) * w, across(i)),
        start: (vh - h) / 2 + phase * round * speeds[i],
        line: { direction: -speeds[i], length: round * speeds[i], max: h + 100 },
      }
      // Решта карток потрібна лише рядам, тут вони чекають над екраном.
      : { w, h, side: (vw - w) / 2, start: -h - 200, line: { direction: 0, length: 1e6, max: 1e4 } };
  });

  // Наскільки зсунути обрізане краєм фото при наведенні, щоб його було видно повністю.
  for (const c of cards) {
    const { side: x, w } = c.loose;
    const grow = 0.07 * w; // на стільки фото виростає в кожен бік
    const move = Math.max(grow - x, 0) || Math.min(vw - grow - w - x, 0);
    c.el.style.setProperty('--slide', vertical ? `${move / 1.14}px` : '0px');
  }

  // При наведенні крайні ряди ростуть до середини, щоб край полотна не обрізав фото.
  cards.forEach((c, i) => {
    c.el.style.transformOrigin = vertical ? '' : `50% ${((i % rowCount) / (rowCount - 1)) * 100}%`;
  });
  table.classList.toggle('loose', vertical);
  markMenu();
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

  const goal = vertical ? 1 : 0;
  const morphing = morph !== goal;
  if (morphing) {
    const part = reducedMotion.matches ? 1 : dt / MORPH_MS;
    morph = goal ? Math.min(1, morph + part) : Math.max(0, morph - part);
  }
  draw(morphing);
  table.classList.toggle('moving', Math.abs(target - position) > 6 || morph !== goal);
  frame = position === target && morph === goal ? 0 : requestAnimationFrame(step);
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

let lean = 0; // куди схиляється скрол: більше нуля — вбік, менше — вгору-вниз
window.addEventListener('wheel', (e) => {
  if (e.ctrlKey || viewer.open || menuOpen) return; // ctrl + коліщатко — масштаб сторінки
  e.preventDefault();
  const unit = e.deltaMode === 1 ? 20 : 1;
  const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.5;
  const delta = (sideways || !e.deltaY ? e.deltaX : e.deltaY) * unit;
  // Стан міняється, коли рух в один бік стійкий, а не від випадкового тремтіння пальців.
  lean = sideways ? Math.max(lean, 0) + Math.abs(delta) : Math.min(lean, 0) - Math.abs(delta);
  if (lean > 60) setVertical(false);
  if (lean < -60) setVertical(true);
  moveTo(target + delta);
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (viewer.open || menuOpen || e.metaKey || e.ctrlKey || e.altKey) return;
  const way = { ArrowDown: 1, ArrowRight: 1, PageDown: 3, ' ': 3, ArrowUp: -1, ArrowLeft: -1, PageUp: -3 }[e.key];
  if (!way || (e.key === ' ' && e.target.closest('button'))) return;
  e.preventDefault();
  setVertical(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight');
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

function setVertical(value) {
  if (vertical === value) return;
  vertical = value;
  layout();
  run();
}

/* Палець: напрям свайпу вибирає стан, а фото під пальцем їде за ним. */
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
    setVertical(Math.abs(dy) > Math.abs(dx));
    const card = cards.find((c) => c.el === drag.figure);
    // Картка, що є лише в рядах, у хаотичній розкладці стоїть на місці (0): тоді лишаємо звичайний напрям.
    if (card) drag.direction = (vertical ? card.loose : card.inRow).line.direction || -1;
    table.setPointerCapture(e.pointerId);
    table.classList.add('dragging');
  }
  moveTo(drag.from + (vertical ? dy : dx) / drag.direction, true);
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

// Кольорова версія лежить поверх сірої. Проявляється при наведенні
// або, на телефоні, під пальцем.
function addColor(el) {
  const grey = el.querySelector('img');
  if (!grey.dataset.color || el.querySelector('.color')) return;
  const color = new Image();
  color.className = 'color';
  color.alt = '';
  color.src = grey.dataset.color;
  color.decode().then(() => {
    if (!el.querySelector('.color')) grey.after(color); // теми могли перемкнути, поки вантажилося
  }, () => {});
}

// На великому чи щільному екрані збільшеному фото бракує 900 px: під курсором підставляємо повний розмір.
async function sharpen(figure) {
  const color = figure.querySelector('.color');
  if (!color || color.dataset.sharp || figure.offsetWidth * 1.28 * devicePixelRatio <= 900) return;
  color.dataset.sharp = 'yes';
  const full = new Image();
  full.src = figure.querySelector('a').href;
  try {
    await full.decode();
    color.src = full.src;
  } catch { /* лишається менша версія */ }
}

table.addEventListener('pointermove', (e) => {
  const figure = e.pointerType === 'mouse' && !drag && e.target.closest('figure');
  if (!figure) return;
  if (!table.classList.contains('moving')) sharpen(figure);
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
  const slot = vertical ? c.loose : c.inRow;
  const middle = vertical ? (table.clientHeight - slot.h) / 2 : (table.clientWidth - slot.w) / 2;
  moveTo((middle - slot.start) / slot.line.direction, true);
});

portrait.addEventListener('change', () => {
  drag = null;
  light(null);
  table.classList.remove('dragging');
  if (touch.matches) setVertical(uprightByDefault());
});

deal();
layout();
new ResizeObserver(layout).observe(table);
document.fonts.ready.then(() => { // зі справжнім шрифтом літери стоять інакше
  measureMarks();
  tint();
});
table.getBoundingClientRect(); // розкладка застосовується одразу, без переходів
table.classList.add('ready'); // до першої розкладки фото сховані
