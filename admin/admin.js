const $ = (selector, root = document) => root.querySelector(selector);
const SIDE = 2000; // найбільша сторона фото на сайті
const LIMIT = 6e6; // стандартна межа PHP на запит — 8 МБ, лишаємо запас

let content;
let revision;
let version = 0; // росте з кожною зміною
let saved = 0;
let busy = false;

if (location.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  location.replace(location.href.replace('http:', 'https:')); // пароль — лише захищеним з'єднанням
}

async function api(action, body) {
  const options = body === undefined ? {} : {
    method: 'POST',
    headers: { 'X-Admin': '1' },
    body: body instanceof Blob ? body : JSON.stringify(body),
  };
  let response;
  try {
    response = await fetch(`api.php?do=${action}`, options);
  } catch {
    throw new Error('No connection. Check the internet and try again.');
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;
  if (response.status === 401) {
    await signInAgain();
    return api(action, body);
  }
  throw new Error(data?.error ?? 'The server did not answer properly. Try again.');
}

/* ---------- Вхід ---------- */

function onSubmit(form, action, done) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const error = $('.error', form);
    const button = $('button', form);
    error.textContent = '';
    button.disabled = true;
    try {
      await api(action, Object.fromEntries(new FormData(form)));
      form.reset();
      done(error);
    } catch (problem) {
      error.textContent = problem.message;
    }
    button.disabled = false;
  });
}

// Якщо вхід застарів посеред роботи, питаємо пароль поверх сторінки, а зміни лишаються.
const again = $('#again');
function signInAgain() {
  if (!again.open) again.showModal();
  return new Promise((resolve, reject) => {
    again.addEventListener('close', () => {
      if (again.returnValue === 'ok') resolve();
      else reject(new Error('Not saved. Sign in to continue.'));
    }, { once: true });
  });
}
again.addEventListener('cancel', () => { again.returnValue = ''; });
onSubmit($('form', again), 'login', () => again.close('ok'));
onSubmit($('#login'), 'login', start);
onSubmit($('#setup'), 'setup', start);
onSubmit($('#password'), 'password', (note) => { note.textContent = 'Password changed.'; });
$('#logout').addEventListener('click', async () => {
  if (version !== saved && !confirm('Sign out without saving your changes?')) return;
  await api('logout', {});
  saved = version;
  location.reload();
});

/* ---------- Стан ---------- */

const status = $('#status');
const saveButton = $('#save');

function say(text, problem = false) {
  status.textContent = text;
  status.classList.toggle('problem', problem);
}
function changed() {
  version++;
  say('Unsaved changes');
  saveButton.disabled = busy;
}
function setBusy(value) {
  busy = value;
  document.body.classList.toggle('busy', value);
  saveButton.disabled = value || version === saved;
}
addEventListener('beforeunload', (e) => {
  if (version !== saved || busy) e.preventDefault();
});

saveButton.addEventListener('click', async () => {
  const sent = version;
  setBusy(true);
  say('Saving…');
  try {
    const answer = await api('save', { content, revision });
    revision = answer.revision;
    saved = sent;
    if (version === sent) {
      content = answer.content;
      draw();
      say('Saved. The site is updated.');
    } else {
      say('Unsaved changes');
    }
  } catch (problem) {
    say(problem.message, true);
  }
  setBusy(false);
});

/* ---------- Фото ---------- */

// Зменшуємо ще в браузері: навіть знімок на 50 МП відправиться швидко й з телефона.
// Поворот з камери враховано, а EXIF разом із місцем зйомки відпадає.
async function shrink(file) {
  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error(`${file.name}: this format does not open. Save it as JPG.`);
  }
  const k = Math.min(1, SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * k));
  canvas.height = Math.max(1, Math.round(image.height * k));
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff'; // JPEG не має прозорості
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.92, 0.8, 0.6]) {
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', quality); });
    if (blob && blob.size < LIMIT) return blob;
  }
  throw new Error(`${file.name}: this photo is too large.`);
}

async function upload(files, use) {
  if (!files.length || busy) return;
  setBusy(true);
  const problems = [];
  for (const [i, file] of files.entries()) {
    say(files.length > 1 ? `Uploading ${i + 1} of ${files.length}…` : 'Uploading…');
    try {
      use(await api('upload', await shrink(file)));
      version++;
    } catch (problem) {
      problems.push(problem.message);
    }
  }
  setBusy(false);
  draw();
  if (problems.length) say(problems.join(' '), true);
  else say('Unsaved changes');
}

function onFiles(input, use, done = () => {}) {
  input.addEventListener('change', async () => {
    const files = [...input.files];
    input.value = '';
    await upload(files, use);
    done();
  });
}

const photoList = $('#photo-list');
let firstNew = 0;
$('#add').addEventListener('change', () => { firstNew = content.photos.length; });
onFiles($('#add'), ({ src }) => {
  content.photos.push({ src, theme: '', place: '', alt: '' });
}, () => {
  const item = photoList.children[firstNew];
  if (item) $('input', item).focus();
});

// Поля з data-key пишуть одразу в об'єкт content.
function bind(root, object) {
  for (const input of root.querySelectorAll('[data-key]')) {
    input.value = object[input.dataset.key];
    input.addEventListener('input', () => {
      object[input.dataset.key] = input.value;
      changed();
    });
  }
}

function drawThemes() {
  const themes = new Set(content.photos.map((p) => p.theme.trim()).filter(Boolean));
  $('#themes').replaceChildren(...[...themes].map((theme) => new Option(theme, theme)));
}

function drawPhotos() {
  $('#count').textContent = content.photos.length;
  drawThemes();
  photoList.replaceChildren(...content.photos.map((photo, i) => {
    const item = $('#photo').content.cloneNode(true).firstElementChild;
    const image = $('img', item);
    image.loading = 'lazy';
    image.src = `../${photo.src}-color-900.webp`;
    bind(item, photo);
    $('[data-key=theme]', item).addEventListener('change', drawThemes);
    const position = $('select', item);
    position.append(...content.photos.map((_, n) => new Option(n + 1, n)));
    position.value = i;
    position.addEventListener('change', () => {
      const to = Number(position.value);
      content.photos.splice(to, 0, ...content.photos.splice(i, 1));
      changed();
      drawPhotos();
      $('select', photoList.children[to]).focus();
    });
    onFiles($('input[type=file]', item), ({ src }) => { photo.src = src; });
    $('.remove', item).addEventListener('click', () => {
      if (content.photos.length === 1) return say('Keep at least one photo on the site.', true);
      if (!confirm('Delete this photo from the site?')) return;
      content.photos.splice(i, 1);
      changed();
      drawPhotos();
      $('.remove', photoList.children[Math.min(i, content.photos.length - 1)]).focus();
    });
    return item;
  }));
}

/* ---------- Тексти ---------- */

for (const input of document.querySelectorAll('[data-field]')) {
  input.addEventListener('input', () => {
    const [key, inner] = input.dataset.field.split('.');
    if (inner) content[key][inner] = input.value;
    else content[key] = input.value;
    changed();
  });
}

onFiles($('#portrait'), ({ src }) => { content.portrait = src; });
$('#no-portrait').addEventListener('click', () => {
  content.portrait = '';
  changed();
  drawPortrait();
});
function drawPortrait() {
  const image = $('.portrait img');
  image.hidden = !content.portrait;
  $('#no-portrait').hidden = !content.portrait;
  if (content.portrait) image.src = `../${content.portrait}-grey-900.webp`;
}

const priceList = $('#price-list');
function drawPrices() {
  priceList.replaceChildren(...content.prices.map((price, i) => {
    const item = $('#price').content.cloneNode(true).firstElementChild;
    bind(item, price);
    $('.remove', item).addEventListener('click', () => {
      content.prices.splice(i, 1);
      changed();
      drawPrices();
      $('#add-price').focus();
    });
    return item;
  }));
}
$('#add-price').addEventListener('click', () => {
  content.prices.push({ title: '', price: '', text: '' });
  changed();
  drawPrices();
  $('input', priceList.lastElementChild).focus();
});

function draw() {
  for (const input of document.querySelectorAll('[data-field]')) {
    input.value = input.dataset.field.split('.').reduce((value, key) => value[key], content);
  }
  drawPhotos();
  drawPortrait();
  drawPrices();
}

async function start() {
  let state;
  try {
    state = await api('state');
  } catch (problem) {
    document.body.textContent = problem.message;
    return;
  }
  for (const view of ['setup', 'login', 'edit']) $(`#${view}`).hidden = view !== state.view;
  if (state.view !== 'edit') return;
  ({ content, revision } = state);
  draw();
}
start();
