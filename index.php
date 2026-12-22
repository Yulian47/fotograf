<?php
// Сторінки на хостингу (адреси *.html веде сюди .htaccess): шаблон, у який підставлено те, що збережено в адмінці.
// Поки нічого не збережено, показує демо з самих шаблонів.
ini_set('display_errors', '0');
require __DIR__ . '/admin/lib.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
$page = $_GET['page'] ?? 'index';
if ($page === 'robots') {
    header('Content-Type: text/plain; charset=utf-8');
    exit("User-agent: *\nAllow: /\n\nSitemap: " . base_url() . "sitemap.xml\n");
}
if (!in_array($page, PAGES, true)) $page = 'index';
$content = load_content();
if (($_GET['page'] ?? '') === 'sitemap') {
    header('Content-Type: application/xml; charset=utf-8');
    exit(render_sitemap($content));
}
// Англійська є лише в демо: збережене в адмінці — однією мовою, тож ведемо на ту саму сторінку без /en/.
$english = ($_GET['lang'] ?? '') === 'en';
if ($english && $content) {
    header('Location: ' . base_url() . ($page === 'index' ? '' : "$page.html"), true, 302);
    exit;
}
$html = $content ? render($content, $page) : preg_replace('~<!--demo-->.*?<!--/demo-->~s', '', file_get_contents(ROOT . ($english ? '/en' : '') . "/$page.html"));
if ($html === '') { // розділ порожній, тож сторінки немає
    header('Location: ./', true, 302);
    exit;
}
echo $html;
