<?php

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

requirePostMethod();
verifyCsrfToken();
rateLimit('login', 10, 900);

$data = requestData();
$email = strtolower(trim((string) ($data['email'] ?? '')));
$password = (string) ($data['password'] ?? '');

if ($email === '' || $password === '') {
    jsonResponse(['ok' => false, 'message' => 'Email and password are required.'], 422);
}

$stmt = db()->prepare('SELECT id, password_hash FROM users WHERE email = :email LIMIT 1');
$stmt->execute(['email' => $email]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password_hash'])) {
    jsonResponse(['ok' => false, 'message' => 'Those credentials do not match our records.'], 401);
}

$_SESSION['user_id'] = (int) $user['id'];
if (shouldRegenerateSessionOnAuth()) {
    session_regenerate_id(false);
    $_SESSION['user_id'] = (int) $user['id'];
}
updateUserLastLogin((int) $user['id']);

$currentUser = currentUser();
if (!$currentUser) {
    jsonResponse([
        'ok' => false,
        'message' => 'Signed in, but the session could not be restored. Please try again.',
    ], 500);
}

recordAnalyticsEvent('user_login', [
    'user' => $currentUser,
    'event_group' => 'auth',
    'label' => $currentUser['email'] ?? $email,
    'metric_key' => 'user_logins',
]);

$payload = [
    'ok' => true,
    'message' => 'Welcome back to your Cloud Bank.',
    'user' => $currentUser,
    'csrf_token' => csrfToken(),
];

session_write_close();

jsonResponse($payload);
