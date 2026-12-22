<?php
// Сторінка на хостингу: index.html, у який підставлено те, що збережено в адмінці.
// Поки нічого не збережено, показує демо з index.html.
ini_set('display_errors', '0');
require __DIR__ . '/admin/lib.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
$content = load_content();
echo $content ? render($content) : file_get_contents(ROOT . '/index.html');
