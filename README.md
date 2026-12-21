# Сайт фотографа

Один екран із двома рядами фото, які під час скролу рухаються назустріч, без збірки та залежностей: `index.html`, `style.css`, `script.js`.
Працює на будь-якому хостингу, достатньо завантажити файли.

Подивитися локально:

```bash
python3 -m http.server 8000
```

## Що замінити перед запуском

У `index.html`:

- `Ім’я Прізвище` — ім’я фотографа (кілька місць);
- `og:image` — повна адреса після підключення домену, сам файл — `images/og.jpg` (1200×630).

## Як додати свої фото

```bash
pip install pillow
```

```bash
python3 tools/photos.py шлях/до/фото/*.jpg
```

Скрипт збереже у `images/` дві версії кожного знімка (900 і 2000 px, WebP, без EXIF і GPS)
та надрукує готові блоки `<figure>`. Вставте їх у `.table` в `index.html` і заповніть
назву, місце та `alt`. Фото по черзі потрапляють у верхній і нижній ряд.

## Ліцензії

- Демофото: [budgie-backgrounds](https://github.com/buddiesofbudgie/budgie-backgrounds), CC0 1.0, частину обрізано.
- Шрифт Geologica: SIL Open Font License, `fonts/OFL.txt`.
