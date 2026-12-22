<?php
// Спільне для сторінки й адмінки: де лежить вміст і як він стає HTML.
const ROOT = __DIR__ . '/..';
const CONTENT = ROOT . '/content'; // усе, що змінює замовник; код сюди нічого не постачає
const PAGES = ['index', 'work', 'about', 'prices', 'contact'];
const CONTACTS = ['email' => 'Email', 'phone' => 'Phone', 'instagram' => 'Instagram', 'city' => 'Based in'];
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
        'contact' => render_contact($c['contact']),
    ];
    if (($sections[$page] ?? 'home') === '') return '';
    $parts = ['head' => render_head($c, $page), 'photos' => implode("\n", array_map('render_photo', $c['photos']))];
    foreach ($sections as $id => $inside) {
        $label = ucfirst($id);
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
    $html = preg_replace_callback('~<p class="place">.*?</p>~s', fn () => $c['place'] === '' ? '' : '<p class="place">' . e($c['place']) . '</p>', $html);
    $html = preg_replace_callback('~(<p class="rights">© \d+ ).*?(\. All)~su', fn ($r) => $r[1] . e($c['rights']) . $r[2], $html);
    if ($page !== 'index') return $html;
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

function render_head(array $c, string $page): string
{
    $home = $page === 'index';
    $title = e(($home ? '' : ucfirst($page) . ' | ') . $c['name'] . ', Photographer');
    $about = e($c['description']);
    $color = $home ? '#f1f1f1' : '#141414';
    $image = is_file(CONTENT . '/og.jpg') ? 'content/og.jpg?' . filemtime(CONTENT . '/og.jpg') : 'images/og-grey.jpg';
    $host = preg_replace('/[^\w.:-]/', '', $_SERVER['HTTP_HOST'] ?? '');
    $folder = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
    $url = e("https://$host$folder/$image");
    return <<<HTML
    <title>$title</title>
      <meta name="description" content="$about">
      <meta name="theme-color" content="$color">
      <meta property="og:type" content="website">
      <meta property="og:title" content="$title">
      <meta property="og:description" content="$about">
      <meta property="og:image" content="$url">
    HTML;
}

function render_photo(array $p): string
{
    $src = e($p['src']);
    $theme = e($p['theme']);
    $place = e($p['place']);
    $alt = e($p['alt'] ?: ($p['place'] ?: 'Photo'));
    [$w, $h] = [(int) $p['w'], (int) $p['h']];
    $ratio = number_format($w / $h, 3, '.', '');
    return <<<HTML
            <figure data-theme="$theme" style="--r:$ratio">
              <a href="$src-color-2000.webp"><img src="$src-grey-900.webp" data-color="$src-color-900.webp" width="$w" height="$h" alt="$alt"></a>
              <figcaption>$place</figcaption>
            </figure>
    HTML;
}

// Обкладинка теми — її перше фото, для All — останнє з усіх.
function render_themes(array $photos): string
{
    $themes = ['All' => $photos];
    foreach ($photos as $p) if ($p['theme'] !== '') $themes[$p['theme']][] = $p;
    $items = '';
    foreach ($themes as $theme => $in) {
        $cover = $theme === 'All' ? end($in) : $in[0];
        $src = e($cover['src']);
        $size = 'width="' . (int) $cover['w'] . '" height="' . (int) $cover['h'] . '"';
        $items .= '<li><a href="./#' . rawurlencode((string) $theme) . "\"><img src=\"$src-grey-900.webp\" $size alt=\"\">"
            . "<img class=\"color\" src=\"$src-color-900.webp\" $size alt=\"\" loading=\"lazy\">"
            . '<span>' . e((string) $theme) . ' <small>' . count($in) . '</small></span></a></li>';
    }
    return "<ul class=\"themes\">$items</ul>";
}

function render_about(array $c): string
{
    $inside = '';
    if ($c['portrait'] !== '') {
        $inside = '<img class="portrait" src="' . e($c['portrait']) . '-grey-900.webp" alt="' . e('Portrait of ' . $c['name']) . '">';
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
