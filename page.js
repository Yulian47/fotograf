// Спільне для головної та сторінок Work, About, Prices, Contact. Вантажиться до першого показу, без defer.

// Плавний перехід між сторінками (стилі — «Переходи» у style.css). Де браузер його не вміє, сторінка просто відкривається.
const isHome = (url) => !/\/(work|about|prices|contact)\.html$/.test(new URL(url).pathname);
window.addEventListener('pagereveal', (e) => {
  const from = window.navigation?.activation?.from?.url;
  if (!e.viewTransition || !from) return;
  const [before, now] = [isHome(from), isHome(location.href)];
  e.viewTransition.types?.add(before === now ? 'section' : now ? 'close' : 'open');
});

// Що було на головній, коли з неї пішли: тема, місце скролу. Close повертає туди ж.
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
  const themes = [...document.querySelectorAll('.themes a')];
  const chosen = `#${encodeURIComponent(savedHome().theme ?? 'All')}`;
  (themes.find((a) => a.hash === chosen) ?? themes[0])?.setAttribute('aria-current', 'true');
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') document.querySelector('.menu-button').click();
  });
});
