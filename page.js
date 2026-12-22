// Мова сторінки: норвезька або англійська (папка en).
const say = (nb, en) => (document.documentElement.lang === 'en' ? en : nb);

// Спільне для головної та сторінок Work, About, Prices, Contact. Вантажиться до першого показу, без defer.

// Плавний перехід між сторінками (стилі — «Переходи» у style.css). Де браузер його не вміє, сторінка просто відкривається.
const isHome = (url) => !/\/(work|about|prices|contact)\.html$/.test(new URL(url).pathname);
window.addEventListener('pagereveal', (e) => {
  const from = window.navigation?.activation?.from?.url;
  if (!e.viewTransition || !from) return;
  const [before, now] = [isHome(from), isHome(location.href)];
  e.viewTransition.types?.add(before === now ? 'section' : now ? 'close' : 'open');
});

// Що було на головній, коли з неї пішли: місце скролу й розкладка. Close повертає туди ж.
function savedHome() {
  try {
    return JSON.parse(sessionStorage.getItem('home')) ?? {};
  } catch {
    return {}; // сховище вимкнено
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!document.body.classList.contains('page')) return;
  const rights = document.querySelector('.rights');
  rights.textContent = rights.textContent.replace(/\d{4}/, new Date().getFullYear());
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) document.querySelector('a.menu-button').click();
  });
});
