<?php
// Спільне для сторінки й адмінки: де лежить вміст і як він стає HTML.
const ROOT = __DIR__ . '/..';
const CONTENT = ROOT . '/content'; // усе, що змінює замовник; код сюди нічого не постачає
const PAGES = ['index', 'work', 'about', 'prices', 'contact'];
const LABELS = ['work' => 'Bilder', 'about' => 'Om meg', 'prices' => 'Priser', 'contact' => 'Kontakt'];
const ALL = 'Alle'; // тема з усіма фото
const CONTACTS = ['email' => 'E-post', 'phone' => 'Telefon', 'instagram' => 'Instagram', 'city' => 'Sted'];
const SOCIAL = ['facebook' => 'Facebook', 'linkedin' => 'LinkedIn']; // повні посилання; Instagram беремо з контактів

function load_content(): ?array
{
    $file = CONTENT . '/content.json';
    $data = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
    if (!is_array($data) || empty($data['photos'])) return null;
    return $data + ['title' => $data['name'], 'place' => '', 'note' => '', 'social' => array_fill_keys(array_keys(SOCIAL), ''), 'rights' => $data['title'] ?? $data['name']];
}

function e(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

// Готова сторінка або '', якщо її розділ порожній.
function render(array $c, string $page): string
{
    $sections = [
        'work' => render_themes($c['photos']),
        'about' => render_about($c),
        'prices' => render_prices($c['prices'], $c['note']),
        'contact' => render_contact($c['contact']) . render_request($c['contact']),
    ];
    if (($sections[$page] ?? 'home') === '') return '';
    $parts = ['head' => render_head($c, $page), 'photos' => implode("\n", array_map('render_photo', $c['photos']))];
    foreach ($sections as $id => $inside) {
        $label = LABELS[$id];
        $parts[$id] = match (true) {
            $inside === '' => '', // порожній розділ у меню не потрапляє
            $id === $page => "<li><h1><a class=\"word\" href=\"$id.html\" aria-current=\"page\">$label</a></h1>"
                . "<section class=\"panel\" id=\"$id\" aria-label=\"$label\">$inside</section></li>",
            default => "<li><a class=\"word\" href=\"$id.html\">$label</a></li>",
        };
    }
    $html = file_get_contents(ROOT . "/$page.html");
    foreach ($parts as $name => $part) {
        $html = preg_replace_callback("~<!--$name-->.*?<!--/$name-->~s", fn () => $part, $html);
    }
    // Вміст з адмінки однією мовою, тож перемикача немає, а на його місці — місто чи країна.
    $html = preg_replace_callback('~<nav class="lang".*?</nav>~s', fn () => $c['place'] === '' || $page !== 'index' ? '' : '<p class="place">' . e($c['place']) . '</p>', $html);
    $html = preg_replace_callback('~(<p class="rights">© \d+ ).*?(</p>)~su', fn ($r) => $r[1] . e($c['rights']) . $r[2], $html);
    if ($page !== 'index') return $html;
    if ($sections['contact'] === '') $html = preg_replace('~<a class="book".*?</a>~s', '', $html);
    return preg_replace_callback('~(<h1[^>]*>).*?</h1>~s', fn ($h1) => $h1[1] . render_title($c['title'], $h1[0]) . '</h1>', $html);
}

// Логотип стає на місце першої великої O. Якщо її немає — перед написом.
function render_title(string $title, string $template): string
{
    preg_match('~<svg class="iris".*?</svg>~s', $template, $logo);
    if (preg_match('/^(.*?)(\S*?)O(\S*)(.*)$/su', $title, $t)) {
        // $t[2] — початок слова з логотипом, $t[3] — його кінець
        $shown = e($t[1]) . '<span class="logo-word">' . e($t[2]) . $logo[0] . e($t[3]) . '</span>' . e($t[4]);
    } else {
        $shown = $logo[0] . ' ' . e($title);
    }
    return '<span class="unseen">' . e($title) . '</span><span aria-hidden="true">' . $shown . '</span>';
}

// Адреса сайту зі скісною рискою в кінці.
function base_url(): string
{
    $host = preg_replace('/[^\w.:-]/', '', $_SERVER['HTTP_HOST'] ?? '');
    return "https://$host" . rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
}

function render_sitemap(?array $c): string
{
    $urls = '';
    foreach (PAGES as $page) {
        if ($c && render($c, $page) === '') continue;
        $urls .= '  <url><loc>' . e(base_url() . ($page === 'index' ? '' : "$page.html")) . "</loc></url>\n";
    }
    return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n$urls</urlset>\n";
}

function render_head(array $c, string $page): string
{
    $home = $page === 'index';
    $city = trim(explode(',', $c['contact']['city'])[0]);
    $who = $c['name'] . ', fotograf' . ($city === '' ? '' : " i $city");
    // Свій опис для кожної сторінки: однакові Google вважає повторами.
    $about = match ($page) {
        'work' => "Bilder av $who: " . implode(', ', array_unique(array_filter(array_column($c['photos'], 'theme')))),
        'about' => preg_replace('/\s+/', ' ', $c['about']),
        'prices' => "Priser hos $who: " . implode(', ', array_column($c['prices'], 'title')),
        'contact' => "Book $who",
        default => '',
    } ?: $c['description'];
    if (mb_strlen($about) > 160) $about = preg_replace('/\s+\S*$/u', '', mb_substr($about, 0, 159)) . '…';
    $color = $home ? '#f1f1f1' : '#141414';
    $image = base_url() . (is_file(CONTENT . '/og.jpg') ? 'content/og.jpg?' . filemtime(CONTENT . '/og.jpg') : 'images/og-grey.jpg');
    $url = base_url() . ($home ? '' : "$page.html");
    $business = $home ? '<script type="application/ld+json">' . render_business($c, $who, $url, $image) . '</script>' : '';
    [$title, $about, $image, $url] = array_map('e', [($home ? '' : LABELS[$page] . ' | ') . $who, $about, $image, $url]);
    return <<<HTML
    <title>$title</title>
      <meta name="description" content="$about">
      <meta name="theme-color" content="$color">
      <meta property="og:type" content="website">
      <meta property="og:title" content="$title">
      <meta property="og:description" content="$about">
      <meta property="og:image" content="$image">
      <link rel="canonical" href="$url">
      $business
    HTML;
}

// Розмітка Schema.org: Google бачить, хто це, де працює і як зв'язатися.
function render_business(array $c, string $who, string $url, string $image): string
{
    [$city, $country] = array_map('trim', explode(',', $c['contact']['city'], 2)) + ['', ''];
    $insta = $c['contact']['instagram'];
    $address = array_filter(['addressLocality' => $city, 'addressCountry' => $country]);
    return json_encode(array_filter([
        '@context' => 'https://schema.org', '@type' => 'LocalBusiness', 'name' => $who, 'description' => $c['description'],
        'url' => $url, 'image' => $image, 'email' => $c['contact']['email'], 'telephone' => $c['contact']['phone'],
        'address' => $address ? ['@type' => 'PostalAddress'] + $address : null,
        'sameAs' => array_values(array_filter([$insta === '' ? '' : instagram($insta), ...array_values($c['social'])])),
    ]), JSON_HEX_TAG | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

function render_photo(array $p): string
{
    $src = e($p['src']);
    $theme = e($p['theme']);
    $place = e($p['place']);
    $alt = e($p['alt'] ?: ($p['place'] ?: 'Bilde'));
    [$w, $h] = [(int) $p['w'], (int) $p['h']];
    $ratio = number_format($w / $h, 3, '.', '');
    return <<<HTML
            <figure data-theme="$theme" style="--r:$ratio">
              <a href="$src-color-2000.webp"><img src="$src-grey-900.webp" data-color="$src-color-900.webp" width="$w" height="$h" alt="$alt"></a>
              <figcaption>$place</figcaption>
            </figure>
    HTML;
}

// Обкладинка теми — її перше фото, для «Alle» — останнє з усіх.
function render_themes(array $photos): string
{
    $themes = [ALL => $photos];
    foreach ($photos as $p) if ($p['theme'] !== '') $themes[$p['theme']][] = $p;
    $items = '';
    foreach ($themes as $theme => $in) {
        $cover = $theme === ALL ? end($in) : $in[0];
        $src = e($cover['src']);
        $size = 'width="' . (int) $cover['w'] . '" height="' . (int) $cover['h'] . '"';
        $items .= '<li><a href="#' . rawurlencode((string) $theme) . "\"><img src=\"$src-grey-900.webp\" $size alt=\"\">"
            . "<img class=\"color\" src=\"$src-color-900.webp\" $size alt=\"\" loading=\"lazy\">"
            . '<span>' . e((string) $theme) . ' <small>' . count($in) . '</small></span></a></li>';
    }
    return "<ul class=\"themes\">$items</ul>";
}

function render_about(array $c): string
{
    $inside = '';
    if ($c['portrait'] !== '') {
        $inside = '<img class="portrait" src="' . e($c['portrait']) . '-grey-900.webp" alt="' . e('Portrett av ' . $c['name']) . '">';
    }
    foreach (preg_split('/\R+/', $c['about'], -1, PREG_SPLIT_NO_EMPTY) as $paragraph) {
        $inside .= '<p>' . e($paragraph) . '</p>';
    }
    $insta = $c['contact']['instagram'];
    $links = [
        'Facebook' => $c['social']['facebook'],
        'Instagram' => $insta === '' ? '' : instagram($insta),
        'LinkedIn' => $c['social']['linkedin'],
    ];
    $items = '';
    foreach (array_filter($links) as $label => $url) $items .= '<li><a href="' . e($url) . "\">$label</a></li>";
    // Самі посилання без тексту й портрета сторінки не роблять.
    return $inside === '' || $items === '' ? $inside : "$inside<ul class=\"social\">$items</ul>";
}

function render_prices(array $prices, string $note): string
{
    $rows = '';
    foreach ($prices as $p) {
        $rows .= '<li><h2>' . e($p['title']) . '</h2><p class="price">' . e($p['price']) . '</p><p>' . e($p['text']) . '</p></li>';
    }
    return $rows === '' ? '' : "<ul class=\"prices\">$rows</ul>" . ($note === '' ? '' : '<p class="note">' . e($note) . '</p>');
}

function instagram(string $user): string
{
    return 'https://www.instagram.com/' . rawurlencode($user) . '/';
}

function render_contact(array $contact): string
{
    $rows = '';
    foreach (CONTACTS as $key => $label) {
        $text = $contact[$key];
        if ($text === '') continue;
        $link = match ($key) {
            'email' => 'mailto:' . $text,
            'phone' => 'tel:' . preg_replace('/[^\d+]/', '', $text),
            'instagram' => instagram($text),
            default => '',
        };
        $shown = e($key === 'instagram' ? "@$text" : $text);
        $rows .= "<div><dt>$label</dt><dd>" . ($link ? '<a href="' . e($link) . "\">$shown</a>" : $shown) . '</dd></div>';
    }
    return $rows === '' ? '' : "<dl class=\"contacts\">$rows</dl>";
}

// Форма запиту (якщо є куди надсилати) і підпис розробника беруться з шаблону contact.html.
function render_request(array $contact): string
{
    if (!array_filter($contact)) return '';
    $template = file_get_contents(ROOT . '/contact.html');
    preg_match('~<form class="request".*?</form>~s', $template, $form);
    preg_match('~<p class="note credit">.*?</p>~s', $template, $credit);
    return ($contact['email'] === '' ? '' : $form[0]) . ($credit[0] ?? '');
}
