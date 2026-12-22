<?php

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

requirePostMethod();
verifyCsrfToken();
rateLimit('register', 8, 900);

$data = requestData();
$name = trim((string) ($data['name'] ?? ''));
$email = strtolower(trim((string) ($data['email'] ?? '')));
$password = (string) ($data['password'] ?? '');

if ($name === '' || $email === '' || $password === '') {
    jsonResponse(['ok' => false, 'message' => 'Name, email, and password are required.'], 422);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['ok' => false, 'message' => 'Please enter a valid email address.'], 422);
}

if (mb_strlen($password) < 8) {
    jsonResponse(['ok' => false, 'message' => 'Use at least 8 characters for your password.'], 422);
}

$check = db()->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
$check->execute(['email' => $email]);

if ($check->fetch()) {
    jsonResponse(['ok' => false, 'message' => 'That email is already registered.'], 409);
}

$stmt = db()->prepare('INSERT INTO users (name, email, password_hash) VALUES (:name, :email, :password_hash)');
$stmt->execute([
    'name' => $name,
    'email' => $email,
    'password_hash' => password_hash($password, PASSWORD_DEFAULT),
]);

$newUserId = (int) db()->lastInsertId();
$_SESSION['user_id'] = $newUserId;
if (shouldRegenerateSessionOnAuth()) {
    session_regenerate_id(false);
    $_SESSION['user_id'] = $newUserId;
}

$currentUser = currentUser();
if (!$currentUser) {
    jsonResponse([
        'ok' => false,
        'message' => 'Account created, but the session could not be restored. Please sign in.',
    ], 500);
}

recordAnalyticsEvent('user_signup', [
    'user' => $currentUser,
    'event_group' => 'auth',
    'label' => $currentUser['email'] ?? $email,
    'metric_key' => 'user_signups',
]);

$payload = [
    'ok' => true,
    'message' => 'Your cloud profile is ready.',
    'user' => $currentUser,
    'csrf_token' => csrfToken(),
];

session_write_close();

jsonResponse($payload);
