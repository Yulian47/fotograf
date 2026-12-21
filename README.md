# Сайт фотографа

Одна сторінка без збірки та залежностей: `index.html`, `style.css`, `script.js`.
Працює на будь-якому хостингу, достатньо завантажити файли.

Подивитися локально:

```bash
python3 -m http.server 8000
```

## Що замінити перед запуском

У `index.html`:

- `Ім’я Прізвище` — ім’я фотографа (кілька місць);
- `hello@example.com` — пошта (в адресі `mailto:` і в тексті);
- тексти в розділі «Про мене» та перелік послуг;
- `og:image` — повна адреса після підключення домену, сам файл — `images/og.jpg` (1200×630);
- рядок «Демофото» у футері, коли демофото вже немає.

## Як додати свої фото

```bash
pip install pillow
```

```bash
python3 tools/photos.py шлях/до/фото/*.jpg
```

Скрипт збереже у `images/` дві версії кожного знімка (900 і 2000 px, WebP, без EXIF і GPS)
та надрукує готові блоки `<figure>`. Вставте їх у `.grid` в `index.html` і заповніть
назву, місце, `alt` та серію `data-cat`: `misto`, `kraievydy` або `pryroda`.
Полотно вгорі сторінки бере перші 20 фото із цієї ж сітки.

Нова серія — це нова кнопка у `.filters` з таким самим значенням `data-filter`.

## Ліцензії

- Демофото: [budgie-backgrounds](https://github.com/buddiesofbudgie/budgie-backgrounds), CC0 1.0, частину обрізано.
- Шрифт Geologica: SIL Open Font License, `fonts/OFL.txt`.
