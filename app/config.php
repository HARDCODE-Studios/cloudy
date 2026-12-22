<?php

declare(strict_types=1);

define('APP_ROOT', dirname(__DIR__));

function loadEnv(string $path): void
{
    if (!is_file($path)) {
        return;
    }

    $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);

    if ($lines === false) {
        return;
    }

    foreach ($lines as $line) {
        $line = trim($line);

        if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) {
            continue;
        }

        [$name, $value] = explode('=', $line, 2);
        $name = trim($name);
        $value = trim($value);

        if ($name === '') {
            continue;
        }

        $value = trim($value, "\"'");

        if (getenv($name) === false) {
            putenv($name . '=' . $value);
            $_ENV[$name] = $value;
        }
    }
}

loadEnv(APP_ROOT . DIRECTORY_SEPARATOR . '.env');

function env(string $key, ?string $default = null): ?string
{
    $value = $_ENV[$key] ?? getenv($key);

    if ($value === false || $value === null || $value === '') {
        return $default;
    }

    return (string) $value;
}

function currentHost(): string
{
    $host = strtolower(trim((string) ($_SERVER['HTTP_HOST'] ?? $_SERVER['SERVER_NAME'] ?? '')));

    if (str_starts_with($host, '[')) {
        $closingBracket = strpos($host, ']');
        return $closingBracket === false ? $host : substr($host, 1, $closingBracket - 1);
    }

    return explode(':', $host, 2)[0];
}

function currentScheme(): string
{
    return isHttpsRequest() ? 'https' : 'http';
}

function isHttpsRequest(): bool
{
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        return true;
    }

    $forwardedProto = strtolower(trim((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')));
    if ($forwardedProto !== '') {
        $parts = array_map('trim', explode(',', $forwardedProto));
        return in_array('https', $parts, true);
    }

    $forwardedSsl = strtolower(trim((string) ($_SERVER['HTTP_X_FORWARDED_SSL'] ?? '')));
    if ($forwardedSsl === 'on') {
        return true;
    }

    return false;
}

function appBaseUrlForHost(string $host, string $path): string
{
    $httpHost = strtolower(trim((string) ($_SERVER['HTTP_HOST'] ?? '')));
    $authority = $httpHost !== '' ? $httpHost : $host;

    return currentScheme() . '://' . $authority . '/' . trim($path, '/');
}

function sessionCookiePath(string $appUrl): string
{
    $configuredPath = trim((string) env('SESSION_COOKIE_PATH', ''));

    if ($configuredPath !== '') {
        $path = str_starts_with($configuredPath, '/') ? $configuredPath : '/' . $configuredPath;

        return rtrim($path, '/') . '/';
    }

    return '/';
}

function normalizedSessionSameSite(bool $isSecure): string
{
    $configured = trim((string) env('SESSION_COOKIE_SAMESITE', $isSecure ? 'None' : 'Lax'));
    $normalized = ucfirst(strtolower($configured));
    $allowed = ['Lax', 'Strict', 'None'];

    if (!in_array($normalized, $allowed, true)) {
        $normalized = $isSecure ? 'None' : 'Lax';
    }

    // Browsers reject SameSite=None cookies unless Secure is also true.
    if (!$isSecure && $normalized === 'None') {
        return 'Lax';
    }

    return $normalized;
}

function runtimeConfig(): array
{
    $host = currentHost();
    $newProductionHost = 'cloudy-with-a-chance-of-details.hardcode-studios.com';
    $isLocal = $host === 'localhost'
        || $host === '127.0.0.1'
        || $host === '::1'
        || str_ends_with($host, '.hc');
    $isNewProduction = $host === $newProductionHost;
    $isLegacyProduction = $host === 'hardcode-studios.com' || $host === 'www.hardcode-studios.com';

    if ($isLocal) {
        return [
            'app_url' => appBaseUrlForHost($host, ''),
            'session_name' => env('SESSION_NAME', 'cloudify_session'),
            'db_host' => env('DB_HOST', '127.0.0.1'),
            'db_port' => env('DB_PORT', '3306'),
            'db_name' => env('DB_NAME', 'cloudify'),
            'db_user' => env('DB_USER', 'root'),
            'db_pass' => env('DB_PASS', ''),
        ];
    }

    if ($isNewProduction) {
        return [
            'app_url' => 'https://' . $newProductionHost,
            'session_name' => env('CLOUDY_PROD_SESSION_NAME', env('SESSION_NAME', 'cloudify_session')),
            'db_host' => env('CLOUDY_PROD_DB_HOST', ''),
            'db_port' => env('CLOUDY_PROD_DB_PORT', '3306'),
            'db_name' => env('CLOUDY_PROD_DB_NAME', ''),
            'db_user' => env('CLOUDY_PROD_DB_USER', ''),
            'db_pass' => env('CLOUDY_PROD_DB_PASS', ''),
        ];
    }

    if ($isLegacyProduction) {
        return [
            'app_url' => appBaseUrlForHost($host, 'cloudy-with-a-chance-of-details'),
            'session_name' => env('PROD_SESSION_NAME', env('SESSION_NAME', 'cloudify_session')),
            'db_host' => env('PROD_DB_HOST', ''),
            'db_port' => env('PROD_DB_PORT', '3306'),
            'db_name' => env('PROD_DB_NAME', ''),
            'db_user' => env('PROD_DB_USER', ''),
            'db_pass' => env('PROD_DB_PASS', ''),
        ];
    }

    return [
        'app_url' => rtrim(env('APP_URL', ''), '/'),
        'session_name' => env('SESSION_NAME', 'cloudify_session'),
        'db_host' => env('DB_HOST', '127.0.0.1'),
        'db_port' => env('DB_PORT', '3306'),
        'db_name' => env('DB_NAME', 'cloudify'),
        'db_user' => env('DB_USER', 'root'),
        'db_pass' => env('DB_PASS', ''),
    ];
}

function appInstalled(): bool
{
    return is_file(APP_ROOT . DIRECTORY_SEPARATOR . '.env')
        && is_file(APP_ROOT . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'install.lock');
}

function ensureSessionStoragePath(): string
{
    $configured = trim((string) env('SESSION_SAVE_PATH', ''));
    $path = $configured !== ''
        ? $configured
        : APP_ROOT . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'sessions';

    if (!is_dir($path) && !@mkdir($path, 0775, true) && !is_dir($path)) {
        $fallback = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'cloudify-sessions';
        if (!is_dir($fallback)) {
            @mkdir($fallback, 0775, true);
        }
        $path = $fallback;
    }

    if (!is_writable($path)) {
        $fallback = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'cloudify-sessions';
        if (!is_dir($fallback)) {
            @mkdir($fallback, 0775, true);
        }
        if (is_writable($fallback)) {
            $path = $fallback;
        }
    }

    return $path;
}

date_default_timezone_set('Africa/Johannesburg');

$runtime = runtimeConfig();

define('APP_NAME', env('APP_NAME', 'Cloudify'));
define('APP_TAGLINE', env('APP_TAGLINE', 'Cloudy with a Chance of Details'));
define('APP_URL', $runtime['app_url']);
define('SESSION_NAME', $runtime['session_name']);
define('DB_HOST', $runtime['db_host']);
define('DB_PORT', $runtime['db_port']);
define('DB_NAME', $runtime['db_name']);
define('DB_USER', $runtime['db_user']);
define('DB_PASS', $runtime['db_pass']);
define('GEMINI_API_KEY', env('GEMINI_API_KEY', ''));
define('GEMINI_VISION_MODEL', env('GEMINI_VISION_MODEL', 'gemini-3.5-flash-lite'));
define('MAX_UPLOAD_MB', max(1, (int) env('MAX_UPLOAD_MB', '32')));
define('VISION_IMAGE_MAX_DIMENSION', (int) env('VISION_IMAGE_MAX_DIMENSION', '1568'));
define('VISION_IMAGE_TARGET_KB', (int) env('VISION_IMAGE_TARGET_KB', '4608'));
define('SESSION_LIFETIME_SECONDS', max(0, (int) env('SESSION_LIFETIME_SECONDS', '2592000')));
define('SESSION_COOKIE_SECURE', isHttpsRequest());
define('SESSION_COOKIE_SAMESITE', normalizedSessionSameSite(SESSION_COOKIE_SECURE));
define('SESSION_COOKIE_DOMAIN', env('SESSION_COOKIE_DOMAIN', ''));
define('APP_BUILD', env('APP_BUILD', '2026-12-22.3'));
define('DEV_ADMIN_EMAILS', env('DEV_ADMIN_EMAILS', 'hardcodestudios.capetown@gmail.com'));
define('SESSION_SAVE_PATH', ensureSessionStoragePath());
define('SESSION_COOKIE_PATH', sessionCookiePath(APP_URL));

if (session_status() !== PHP_SESSION_ACTIVE) {
    ini_set('session.save_path', SESSION_SAVE_PATH);
    ini_set('session.gc_maxlifetime', (string) SESSION_LIFETIME_SECONDS);
    ini_set('session.cookie_lifetime', (string) SESSION_LIFETIME_SECONDS);
    ini_set('session.use_cookies', '1');
    ini_set('session.use_only_cookies', '1');
    session_name(SESSION_NAME);
    session_set_cookie_params([
        'lifetime' => SESSION_LIFETIME_SECONDS,
        'path' => SESSION_COOKIE_PATH,
        'domain' => SESSION_COOKIE_DOMAIN,
        'httponly' => true,
        'samesite' => SESSION_COOKIE_SAMESITE,
        'secure' => SESSION_COOKIE_SECURE,
    ]);
    session_start();
}
