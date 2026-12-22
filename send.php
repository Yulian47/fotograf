<?php
// Форма запиту зі сторінки Contact: надсилає лист на пошту, вказану в адмінці. На сайті нічого не зберігає.
ini_set('display_errors', '0');
require __DIR__ . '/admin/lib.php';

const PER_HOUR = 5; // листів за годину з однієї адреси

// Самі слова двома мовами лежать у contact.js.
function answer(int $code, string $result): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    exit(json_encode(['result' => $result]));
}

// Лічильник тримає лише відбиток адреси й час, старше за годину прибирає.
function too_many(): bool
{
    $file = fopen(CONTENT . '/requests.php', 'c+');
    if (!$file || !flock($file, LOCK_EX)) return true;
    $guard = "<?php exit; ?>\n";
    $log = json_decode(substr((string) stream_get_contents($file), strlen($guard)), true) ?: [];
    $log = array_values(array_filter($log, fn ($t) => $t[1] > time() - 3600));
    $who = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? '');
    $full = count(array_filter($log, fn ($t) => $t[0] === $who)) >= PER_HOUR;
    if (!$full) $log[] = [$who, time()];
    ftruncate($file, 0);
    rewind($file);
    fwrite($file, $guard . json_encode($log));
    fclose($file);
    return $full;
}

$field = function (string $name, int $max): string {
    $text = $_POST[$name] ?? '';
    return is_string($text) && mb_check_encoding($text, 'UTF-8') ? trim(mb_substr($text, 0, $max)) : '';
};

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') answer(405, 'failed');
if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin') answer(403, 'failed');
$to = load_content()['contact']['email'] ?? '';
if ($to === '') answer(503, 'demo');
if ($field('website', 100) !== '') answer(200, 'sent'); // приховане поле заповнюють лише боти

$name = preg_replace('/[\p{C}\s]+/u', ' ', $field('name', 80));
$email = $field('email', 120);
$text = $field('message', 3000);
if ($name === '' || $text === '') answer(400, 'empty');
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) answer(400, 'email');
if (too_many()) answer(429, 'many');

$host = preg_replace('/^www\.|:\d+$|[^\w.:-]/', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
$sent = mail(
    $to,
    '=?UTF-8?B?' . base64_encode("Forespørsel fra $name") . '?=',
    chunk_split(base64_encode("$text\n\n$name\n$email\n")),
    ['From' => "noreply@$host", 'Reply-To' => $email, 'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=utf-8', 'Content-Transfer-Encoding' => 'base64'],
);
$sent ? answer(200, 'sent') : answer(500, 'failed');
