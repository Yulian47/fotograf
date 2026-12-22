<?php
// Форма запиту зі сторінки Contact: надсилає лист на пошту, вказану в адмінці. На сайті нічого не зберігає.
ini_set('display_errors', '0');
require __DIR__ . '/admin/lib.php';

const PER_HOUR = 5; // листів за годину з однієї адреси

function answer(int $code, string $message): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    exit(json_encode(['message' => $message], JSON_UNESCAPED_UNICODE));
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

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') answer(405, 'Use the form on the Contact page.');
if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin') !== 'same-origin') answer(403, 'Use the form on the Contact page.');
$to = load_content()['contact']['email'] ?? '';
if ($to === '') answer(503, 'This is a demo, so nothing was sent.');
if ($field('website', 100) !== '') answer(200, 'Thank you. Your message is sent.'); // приховане поле заповнюють лише боти

$name = preg_replace('/[\p{C}\s]+/u', ' ', $field('name', 80));
$email = $field('email', 120);
$text = $field('message', 3000);
if ($name === '' || $text === '') answer(400, 'Fill in all the fields.');
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) answer(400, 'Check the email address.');
if (too_many()) answer(429, 'Too many messages. Try again in an hour.');

$host = preg_replace('/^www\.|:\d+$|[^\w.:-]/', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
$sent = mail(
    $to,
    '=?UTF-8?B?' . base64_encode("Request from $name") . '?=',
    chunk_split(base64_encode("$text\n\n$name\n$email\n")),
    ['From' => "noreply@$host", 'Reply-To' => $email, 'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=utf-8', 'Content-Transfer-Encoding' => 'base64'],
);
$sent ? answer(200, 'Thank you. Your message is sent.') : answer(500, "The message was not sent. Write to $to instead.");
