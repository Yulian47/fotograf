# Сайт фотографа

Один екран із фото, які під час скролу рухаються назустріч, без збірки та залежностей: `index.html`, `style.css`, `script.js`.
Працює на будь-якому хостингу, достатньо завантажити файли.

Подивитися локально:

```bash
python3 -m http.server 8000
```

## Що замінити перед запуском

У `index.html`:

- `Name Surname` — ім’я фотографа (кілька місць);
- `og:image` — повна адреса після підключення домену, сам файл — `images/og-grey.jpg` (1200×630).

## Як додати свої фото

```bash
pip install pillow
```

```bash
python3 tools/photos.py шлях/до/фото/*.jpg
```

Скрипт збереже у `images/` дві версії кожного знімка (900 і 2000 px, WebP, без EXIF і GPS)
та надрукує готові блоки `<figure>`. Вставте їх у `.table` в `index.html` і заповніть
назву, місце та `alt`.

## Рух фото

Тригер — поворот екрана. Горизонтально фото стоять у двох рядах, що рухаються
назустріч, вертикально — у колонках (одні їдуть угору, інші вниз).
Тривалість переходу задає `MORPH_MS` у `script.js`.

## Ліцензії

- Демофото: пакети [budgie-backgrounds](https://github.com/buddiesofbudgie/budgie-backgrounds) та
  ubuntu-wallpapers-focal (Matt McNulty, Ryan Stone, Brad Huchteman), CC0 1.0.
  Знімки обрізано й переведено в чорно-біле.
- Шрифт Host Grotesk (лише латиниця): SIL Open Font License, `fonts/OFL.txt`.
