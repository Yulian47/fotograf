<?php
// Сторінки на хостингу (адреси *.html веде сюди .htaccess): шаблон, у який підставлено те, що збережено в адмінці.
// Поки нічого не збережено, показує демо з самих шаблонів.
ini_set('display_errors', '0');
require __DIR__ . '/admin/lib.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
$page = $_GET['page'] ?? 'index';
if (!in_array($page, PAGES, true)) $page = 'index';
$content = load_content();
$html = $content ? render($content, $page) : file_get_contents(ROOT . "/$page.html");
if ($html === '') { // розділ порожній, тож сторінки немає
    header('Location: ./', true, 302);
    exit;
}
echo $html;
