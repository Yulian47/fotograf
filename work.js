// Сторінка Work: список тем і каталог. Адреса work.html#By відкриває каталог теми By, перша тема списку — усі фото.

const everyPhoto = figures;
const menu = document.querySelector('.menu');
const themes = [...document.querySelectorAll('.themes a')];
const catalog = document.querySelector('.catalog');
const heading = catalog.querySelector('h2');
const tabs = catalog.querySelector('.tabs');
const themeOf = (a) => decodeURIComponent(a.hash.slice(1));
const ALL = themeOf(themes[0]);
let open = ''; // тема, каталог якої відкрито

// Над списком стоїть фото теми, на яку навели востаннє.
function cover(link) {
  for (const a of themes) a.classList.toggle('shown', a === link);
}
for (const a of themes) {
  a.addEventListener('pointerenter', () => cover(a));
  a.addEventListener('focus', () => cover(a));
  const tab = document.createElement('a');
  tab.href = a.hash;
  tab.textContent = themeOf(a);
  tabs.append(tab);
}

function route() {
  let name = '';
  try {
    name = decodeURIComponent(location.hash.slice(1));
  } catch { /* зіпсована адреса */ }
  const link = themes.find((a) => themeOf(a) === name);
  const was = open;
  open = link ? name : '';
  if (viewer.open) viewer.close();
  menu.hidden = Boolean(open);
  catalog.hidden = !open;
  if (open) {
    figures = everyPhoto.filter((f) => open === ALL || f.dataset.theme === open);
    for (const photo of everyPhoto) photo.hidden = !figures.includes(photo);
    heading.textContent = `${open}, ${figures.length} ${say('bilder', 'photos')}`;
    for (const tab of tabs.children) tab.toggleAttribute('aria-current', themeOf(tab) === open);
    cover(link);
    if (open !== was) {
      window.scrollTo(0, 0);
      heading.focus({ preventScroll: true });
    }
  } else if (was) {
    window.scrollTo(0, 0);
    themes.find((a) => themeOf(a) === was).focus({ preventScroll: true });
  }
}
window.addEventListener('popstate', route); // сюди потрапляють і натиск на тему, і кнопка «Назад»

// У каталозі Close повертає до списку тем, а вже звідти — на головну.
document.querySelector('a.menu-button').addEventListener('click', (e) => {
  if (!open || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  history.pushState(null, '', location.pathname + location.search);
  route();
});

/* ---------- Фото в каталозі ---------- */

const grid = catalog.querySelector('.grid');

// Кольорову версію вантажимо, лише коли на фото навели, торкнулися його чи вибрали клавішею Tab.
function addColor(e) {
  const grey = e.target.closest('figure')?.querySelector('img');
  if (!grey || grey.nextElementSibling) return;
  const color = new Image();
  color.className = 'color';
  color.alt = '';
  color.src = grey.dataset.color;
  color.decode().then(() => {
    if (!grey.nextElementSibling) grey.after(color);
  }, () => {});
}
grid.addEventListener('pointerover', addColor);
grid.addEventListener('focusin', addColor);

let lit = null; // фото, якого торкається палець
function light(figure) {
  lit?.classList.remove('lit');
  lit = figure;
  lit?.classList.add('lit');
}
grid.addEventListener('touchstart', (e) => light(e.target.closest('figure')), { passive: true });
for (const type of ['touchend', 'touchcancel']) window.addEventListener(type, () => light(null), { passive: true });

grid.addEventListener('click', (e) => {
  const link = e.target.closest('a');
  if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  openViewer(figures.indexOf(link.parentElement));
});

cover(themes[0]);
route();
