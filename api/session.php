<?php

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$payload = [
    'ok' => true,
    'user' => currentUser(),
    'csrf_token' => csrfToken(),
    'build' => APP_BUILD,
];

session_write_close();

jsonResponse($payload);
