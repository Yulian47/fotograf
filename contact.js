// Форма запиту на сторінці Contact. Лист надсилає send.php.
const TEXTS = {
  sending: say('Sender…', 'Sending…'),
  sent: say('Takk. Meldingen er sendt.', 'Thank you. Your message is sent.'),
  demo: say('Dette er en demo, så ingenting ble sendt.', 'This is a demo, so nothing was sent.'),
  empty: say('Fyll ut alle feltene.', 'Fill in all the fields.'),
  email: say('Sjekk e-postadressen.', 'Check the email address.'),
  many: say('For mange meldinger. Prøv igjen om en time.', 'Too many messages. Try again in an hour.'),
  failed: say('Meldingen ble ikke sendt. Bruk e-post eller telefon.', 'The message was not sent. Use email or phone instead.'),
  offline: say('Ingen forbindelse. Prøv igjen.', 'No connection. Try again.'),
};

const form = document.querySelector('.request');
form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const status = form.querySelector('[role=status]');
  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = TEXTS.sending;
  try {
    const response = await fetch(form.action, { method: 'POST', body: new FormData(form) });
    // Сервер без PHP (GitHub Pages) відповідає не JSON
    const json = response.headers.get('Content-Type')?.includes('json');
    status.textContent = json ? TEXTS[(await response.json()).result] ?? TEXTS.failed : TEXTS.demo;
    if (json && response.ok) form.reset();
  } catch {
    status.textContent = TEXTS.offline;
  }
  button.disabled = false;
});
