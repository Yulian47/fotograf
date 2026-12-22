<?php
// Дії адмінки. Відповідь завжди JSON; у разі помилки — {"error": "..."} і відповідний код.
ini_set('display_errors', '0');
require __DIR__ . '/lib.php';

const DAYS_SIGNED_IN = 7;
const TRIES = 8; // невдалих входів з однієї адреси за чверть години
const MAX_SIDE = 6000; // запобіжник пам'яті: браузер надсилає не більше 2000 px

set_exception_handler(function (Throwable $e) {
    error_log((string) $e);
    fail('Something went wrong on the server. Try again.', 500);
});

function reply(array $data): never
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

function fail(string $message, int $code = 400): never
{
    http_response_code($code);
    reply(['error' => $message]);
}

// Спершу тимчасовий файл, потім заміна: сторінка ніколи не прочитає недописане.
function put(string $file, string $data): void
{
    $temp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (file_put_contents($temp, $data) !== strlen($data) || !rename($temp, $file)) {
        @unlink($temp);
        throw new RuntimeException("Cannot write $file");
    }
}

/* ---------- Вхід ---------- */

// Таємне лежить у файлах .php, які нічого не виводять, тож через браузер його не прочитати.
function secret(string $name): ?array
{
    $file = CONTENT . "/$name.php";
    if (!is_file($file)) return null;
    $data = json_decode(substr((string) file_get_contents($file), strlen("<?php exit; ?>\n")), true);
    return is_array($data) ? $data : null;
}

function put_secret(string $name, array $data): void
{
    put(CONTENT . "/$name.php", "<?php exit; ?>\n" . json_encode($data));
}

function ticket(int $until, array $auth): string
{
    return $until . '.' . hash_hmac('sha256', (string) $until, $auth['key']);
}

function signed_in(): bool
{
    $auth = secret('auth');
    $cookie = $_COOKIE['admin'] ?? '';
    if (!is_string($cookie)) return false;
    // Саме до крапки: "123.4e5…" PHP прочитав би як число зі степенем.
    $until = (int) strstr($cookie, '.', true);
    return $auth && $until > time() && hash_equals(ticket($until, $auth), $cookie);
}

function cookie(string $value, int $until): void
{
    $local = preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/', $_SERVER['HTTP_HOST'] ?? '');
    setcookie('admin', $value, [
        'expires' => $until, 'path' => rtrim(dirname($_SERVER['SCRIPT_NAME']), '/') . '/',
        'secure' => !$local, 'httponly' => true, 'samesite' => 'Strict',
    ]);
}

function sign_in(): void
{
    $until = time() + DAYS_SIGNED_IN * 86400;
    cookie(ticket($until, secret('auth')), $until);
}

function set_password(mixed $password): void
{
    if (!is_string($password) || strlen($password) < 10) fail('The password needs at least 10 characters.');
    if (strlen($password) > 72) fail('The password is too long.');
    // Новий ключ завершує всі попередні входи.
    put_secret('auth', ['hash' => password_hash($password, PASSWORD_DEFAULT), 'key' => bin2hex(random_bytes(32))]);
}

// Рахує спробу ще до перевірки, щоб паралельні запити не обійшли межу.
function count_try(): void
{
    $lock = lock('tries');
    $now = time();
    $who = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? '');
    $tries = array_filter(secret('tries') ?? [], fn ($t) => $t[1] > $now - 900);
    if (count(array_filter($tries, fn ($t) => $t[0] === $who)) >= TRIES) {
        fail('Too many attempts. Try again in 15 minutes.', 429);
    }
    $tries[] = [$who, $now];
    put_secret('tries', array_values($tries));
    flock($lock, LOCK_UN);
}

function forget_tries(): void
{
    $who = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? '');
    put_secret('tries', array_values(array_filter(secret('tries') ?? [], fn ($t) => $t[0] !== $who)));
}

function lock(string $name)
{
    $handle = fopen(CONTENT . "/$name.lock", 'c');
    if (!$handle || !flock($handle, LOCK_EX)) throw new RuntimeException('Cannot lock');
    return $handle;
}

// Перший пароль може задати лише той, хто має доступ до файлів хостингу: код лежить у папці content.
function prepare_folder(): void
{
    if (!is_dir(CONTENT . '/photos') && !@mkdir(CONTENT . '/photos', 0755, true) && !is_dir(CONTENT . '/photos')) {
        fail('The server cannot create the “content” folder. Check the folder permissions.', 500);
    }
    // Порожні сторінки, щоб сервер не показував список файлів.
    foreach ([CONTENT, CONTENT . '/photos'] as $folder) {
        if (!is_file("$folder/index.html")) put("$folder/index.html", '');
    }
    if (!secret('auth') && !is_file(CONTENT . '/setup-code.php')) {
        put(CONTENT . '/setup-code.php', "<?php exit; ?>\n" . strtoupper(bin2hex(random_bytes(5))) . "\n");
    }
}

/* ---------- Вміст ---------- */

// Поки замовник нічого не зберіг, починаємо з демо, що лежить у шаблонах сторінок.
function demo(): array
{
    $open = function (string $name): array {
        $page = new DOMDocument();
        @$page->loadHTML('<?xml encoding="UTF-8">' . file_get_contents(ROOT . "/$name.html"));
        $x = new DOMXPath($page);
        return [$x, fn (string $path, ?DOMNode $in = null) => trim((string) $x->evaluate("string($path)", $in))];
    };
    [$x, $text] = $open('index');
    $photos = [];
    foreach ($x->query('//figure') as $f) {
        $photos[] = [
            'src' => str_replace('-grey-900.webp', '', $text('.//img/@src', $f)),
            'theme' => $text('@data-theme', $f), 'place' => $text('figcaption', $f), 'alt' => $text('.//img/@alt', $f),
            'w' => (int) $text('.//img/@width', $f), 'h' => (int) $text('.//img/@height', $f),
        ];
    }
    [$onPrices, $price] = $open('prices');
    $prices = [];
    foreach ($onPrices->query('//ul[@class="prices"]/li') as $li) {
        $prices[] = ['title' => $price('h2', $li), 'price' => $price('p[1]', $li), 'text' => $price('p[2]', $li)];
    }
    [$onAbout, $about] = $open('about');
    $paragraphs = [];
    foreach ($onAbout->query('//section[@id="about"]/p') as $p) $paragraphs[] = trim($p->textContent);
    [, $detail] = $open('contact');
    $contact = [];
    // Контакт із позначкою (example) чужий, тож в адмінці поле порожнє, доки не впишуть справжній
    foreach (CONTACTS as $key => $label) $contact[$key] = preg_replace('~^@|^.*\(example\)$~', '', $detail("//dt[.='$label']/following-sibling::dd"));
    return [
        'title' => $text('//h1/span[@class="unseen"]'),
        'rights' => preg_replace('~^© \d+ |\. All rights reserved\.$~u', '', $text('//p[@class="rights"]')),
        'place' => $text('//p[@class="place"]'),
        'name' => explode(',', $text('//title'))[0], 'description' => $text('//meta[@name="description"]/@content'),
        'about' => implode("\n\n", $paragraphs), 'portrait' => str_replace('-grey-900.webp', '', $about('//img[@class="portrait"]/@src')),
        'social' => array_fill_keys(array_keys(SOCIAL), ''), // у демо немає справжніх адрес
        'note' => $price('//p[@class="note"]'),
        'prices' => $prices, 'contact' => $contact, 'photos' => $photos,
    ];
}

// Номер збереження: не дає двом відкритим вкладкам затерти зміни одна одної.
function revision(): string
{
    return (string) @md5_file(CONTENT . '/content.json');
}

function line(mixed $value, int $max = 200): string
{
    return trim(preg_replace('/\s+/u', ' ', block($value, $max)));
}

function block(mixed $value, int $max = 3000): string
{
    if (!is_string($value) || !mb_check_encoding($value, 'UTF-8')) return '';
    return trim(mb_substr(preg_replace('/[^\P{C}\n]/u', '', str_replace("\r\n", "\n", $value)), 0, $max));
}

// Приймає лише фото, які справді лежать у папці демо чи замовника.
function photo_size(mixed $src): ?array
{
    if (!is_string($src) || !preg_match('~^(images/[a-z0-9-]+|content/photos/[0-9a-f]{16})$~D', $src)) return null;
    $size = @getimagesize(ROOT . "/$src-grey-900.webp");
    return $size ? [$size[0], $size[1]] : null;
}

function clean(array $in): array
{
    $photos = [];
    foreach (array_slice(array_values((array) ($in['photos'] ?? [])), 0, 300) as $p) {
        $size = photo_size($p['src'] ?? null);
        if (!$size) fail('One of the photos is no longer on the server. Reload the page and try again.');
        $theme = line($p['theme'] ?? '', 40);
        $photos[] = [
            'src' => $p['src'], 'theme' => strcasecmp($theme, 'All') ? $theme : '',
            'place' => line($p['place'] ?? '', 120), 'alt' => line($p['alt'] ?? ''), 'w' => $size[0], 'h' => $size[1],
        ];
    }
    if (!$photos) fail('Keep at least one photo on the site.');

    $prices = [];
    foreach (array_slice(array_values((array) ($in['prices'] ?? [])), 0, 12) as $p) {
        $price = ['title' => line($p['title'] ?? '', 80), 'price' => line($p['price'] ?? '', 40), 'text' => line($p['text'] ?? '', 400)];
        if (implode('', $price) !== '') $prices[] = $price;
    }
    $contact = [];
    foreach (CONTACTS as $key => $label) $contact[$key] = line($in['contact'][$key] ?? '', 120);
    // Можна вставити і @ім'я, і повне посилання.
    $contact['instagram'] = preg_replace('~^(https?://)?(www\.)?instagram\.com/|^@|[/?].*$~i', '', $contact['instagram']);
    if ($contact['email'] !== '' && !filter_var($contact['email'], FILTER_VALIDATE_EMAIL)) fail('Check the email address.');

    $social = [];
    foreach (SOCIAL as $key => $label) {
        $link = preg_replace('~^(?!https?://)(?=.)~i', 'https://', line($in['social'][$key] ?? '', 200));
        if ($link !== '' && !preg_match("~^https?://([a-z0-9-]+\\.)*$key\\.com/\\S+$~iD", $link)) fail("Paste the full link to your $label page.");
        $social[$key] = $link;
    }

    $name = line($in['name'] ?? '', 80);
    if ($name === '') fail('Enter the name.');
    $title = line($in['title'] ?? '', 60);
    if ($title === '') fail('Enter the heading at the top.');
    $portrait = $in['portrait'] ?? '';
    return [
        'title' => $title, 'rights' => line($in['rights'] ?? '', 60) ?: $title, 'place' => line($in['place'] ?? '', 40), 'name' => $name, 'description' => line($in['description'] ?? '', 300), 'about' => block($in['about'] ?? ''),
        'portrait' => photo_size($portrait) ? $portrait : '',
        'note' => line($in['note'] ?? '', 200),
        'prices' => $prices, 'contact' => $contact, 'social' => $social, 'photos' => $photos,
    ];
}

/* ---------- Фото ---------- */

function resized(GdImage $image, int $side): GdImage
{
    [$w, $h] = [imagesx($image), imagesy($image)];
    $k = min(1, $side / max($w, $h));
    $copy = imagecreatetruecolor(max(1, (int) round($w * $k)), max(1, (int) round($h * $k)));
    imagefill($copy, 0, 0, 0xFFFFFF); // прозорі PNG лягають на біле
    imagecopyresampled($copy, $image, 0, 0, 0, 0, imagesx($copy), imagesy($copy), $w, $h);
    return $copy;
}

// Чорно-біла версія з розтягнутим контрастом, як у tools/photos.py.
function grey(GdImage $image): GdImage
{
    imagefilter($image, IMG_FILTER_GRAYSCALE);
    [$w, $h] = [imagesx($image), imagesy($image)];
    $count = array_fill(0, 256, 0);
    for ($y = 0; $y < $h; $y++) for ($x = 0; $x < $w; $x++) $count[imagecolorat($image, $x, $y) & 255]++;
    $cut = $w * $h * 0.003;
    for ($low = 0, $sum = $count[0]; $sum <= $cut && $low < 255; $sum += $count[++$low]);
    for ($high = 255, $sum = $count[255]; $sum <= $cut && $high > 0; $sum += $count[--$high]);
    if ($high <= $low) return $image;
    $map = [];
    for ($i = 0; $i < 256; $i++) $map[] = (int) round(max(0, min(255, ($i - $low) * 255 / ($high - $low)))) * 0x010101;
    for ($y = 0; $y < $h; $y++) for ($x = 0; $x < $w; $x++) imagesetpixel($image, $x, $y, $map[imagecolorat($image, $x, $y) & 255]);
    return $image;
}

// Кожен файл перемальовуємо: чужий код чи дані зйомки в ньому не виживають.
function store_photo(string $data): array
{
    $info = @getimagesizefromstring($data);
    if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) fail('This file is not a photo.');
    if (max($info[0], $info[1]) > MAX_SIDE) fail('This photo is too large.');
    $image = @imagecreatefromstring($data);
    if (!$image) fail('This photo is damaged.');
    $src = 'content/photos/' . bin2hex(random_bytes(8));
    $small = resized($image, 900);
    $size = ['w' => imagesx($small), 'h' => imagesy($small)];
    $done = imagewebp(resized($image, 2000), ROOT . "/$src-color-2000.webp", 80)
        && imagewebp($small, ROOT . "/$src-color-900.webp", 80)
        && imagewebp(grey($small), ROOT . "/$src-grey-900.webp", 78);
    if (!$done) {
        remove_photo($src);
        throw new RuntimeException('Cannot save the photo');
    }
    return ['src' => $src] + $size;
}

function remove_photo(string $src): void
{
    foreach (['color-2000', 'color-900', 'grey-900'] as $kind) @unlink(ROOT . "/$src-$kind.webp");
}

// Прибирає з сервера фото, яких більше немає на сайті. Щойно завантажені, але ще не збережені, чекають добу.
function sweep(array $before, array $now): void
{
    $used = fn (array $c) => array_filter([...array_column($c['photos'] ?? [], 'src'), $c['portrait'] ?? '']);
    $keep = array_flip($used($now));
    $dropped = array_flip($used($before));
    foreach (glob(CONTENT . '/photos/*-grey-900.webp') ?: [] as $file) {
        $src = 'content/photos/' . basename($file, '-grey-900.webp');
        if (!isset($keep[$src]) && (isset($dropped[$src]) || filemtime($file) < time() - 86400)) remove_photo($src);
    }
}

// Картинка для соцмереж: перше фото, обрізане до 1200×630.
function share_image(string $src): void
{
    $photo = @imagecreatefromwebp(ROOT . "/$src-color-2000.webp");
    if (!$photo) return;
    [$w, $h] = [imagesx($photo), imagesy($photo)];
    $k = max(1200 / $w, 630 / $h);
    [$cw, $ch] = [(int) (1200 / $k), (int) (630 / $k)];
    $card = imagecreatetruecolor(1200, 630);
    imagecopyresampled($card, $photo, 0, 0, intdiv($w - $cw, 2), intdiv($h - $ch, 2), 1200, 630, $cw, $ch);
    imagejpeg(grey($card), CONTENT . '/og.jpg', 82);
}

/* ---------- Дії ---------- */

$do = $_GET['do'] ?? '';
if ($do === 'state') {
    prepare_folder();
    if (!secret('auth')) reply(['view' => 'setup']);
    if (!signed_in()) reply(['view' => 'login']);
    reply(['view' => 'edit', 'content' => load_content() ?? demo(), 'revision' => revision()]);
}

// Усе інше щось змінює. Власний заголовок не може додати чужий сайт, тож запит точно з адмінки.
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || ($_SERVER['HTTP_X_ADMIN'] ?? '') !== '1') fail('Not allowed.', 405);
prepare_folder();
$body = (string) file_get_contents('php://input');
$in = $do === 'upload' ? [] : (json_decode($body, true) ?: []);
if (!is_array($in)) $in = [];

if ($do === 'setup') {
    if (secret('auth')) fail('The password is already set. Reload the page.', 403);
    count_try();
    $code = trim(substr((string) file_get_contents(CONTENT . '/setup-code.php'), strlen("<?php exit; ?>\n")));
    if (!is_string($in['code'] ?? null) || !hash_equals($code, strtoupper(trim($in['code'])))) fail('The setup code is not correct.', 403);
    set_password($in['password'] ?? null);
    unlink(CONTENT . '/setup-code.php');
    forget_tries();
    sign_in();
    reply(['ok' => true]);
}
if ($do === 'login') {
    count_try();
    if (!is_string($in['password'] ?? null) || !password_verify($in['password'], secret('auth')['hash'] ?? '')) fail('The password is not correct.', 403);
    forget_tries();
    sign_in();
    reply(['ok' => true]);
}
if ($do === 'logout') {
    cookie('', 1);
    reply(['ok' => true]);
}

if (!signed_in()) fail('Sign in again.', 401);

if ($do === 'password') {
    count_try();
    if (!is_string($in['old'] ?? null) || !password_verify($in['old'], secret('auth')['hash'])) fail('The current password is not correct.', 403);
    set_password($in['password'] ?? null);
    forget_tries();
    sign_in();
    reply(['ok' => true]);
}
if ($do === 'upload') reply(store_photo($body));
if ($do === 'save') {
    $lock = lock('save');
    if (($in['revision'] ?? '') !== revision()) fail('The site was changed in another window. Reload this page to see the latest version.', 409);
    $before = load_content() ?? [];
    $now = clean((array) ($in['content'] ?? []));
    put(CONTENT . '/content.json', json_encode($now, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR));
    sweep($before, $now);
    if (($before['photos'][0]['src'] ?? '') !== $now['photos'][0]['src']) share_image($now['photos'][0]['src']);
    reply(['content' => $now, 'revision' => revision()]);
}
fail('Unknown action.', 404);
