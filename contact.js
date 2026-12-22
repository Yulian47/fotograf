// Форма запиту на сторінці Contact. Лист надсилає send.php.
const form = document.querySelector('.request');
form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const status = form.querySelector('[role=status]');
  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = 'Sending…';
  try {
    const response = await fetch(form.action, { method: 'POST', body: new FormData(form) });
    // Сервер без PHP (GitHub Pages) відповідає не JSON
    const json = response.headers.get('Content-Type')?.includes('json');
    status.textContent = json ? (await response.json()).message : 'This is a demo, so nothing was sent.';
    if (json && response.ok) form.reset();
  } catch {
    status.textContent = 'No connection. Try again.';
  }
  button.disabled = false;
});
