<?php

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

requirePostMethod();
verifyCsrfToken();

$user = currentUser();

if ($user) {
    recordAnalyticsEvent('user_logout', [
        'user' => $user,
        'event_group' => 'auth',
        'label' => $user['email'] ?? null,
        'metric_key' => 'user_logouts',
    ]);
}

if (session_status() === PHP_SESSION_ACTIVE) {
    $params = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => $params['path'] ?: '/',
        'domain' => $params['domain'] ?? '',
        'secure' => (bool) ($params['secure'] ?? false),
        'httponly' => (bool) ($params['httponly'] ?? true),
        'samesite' => $params['samesite'] ?? 'Lax',
    ]);
}

$_SESSION = [];
session_destroy();

jsonResponse([
    'ok' => true,
    'message' => 'You have been signed out.',
]);
