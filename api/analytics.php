<?php

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$user = requireDevUser();

jsonResponse([
    'ok' => true,
    'user' => $user,
    'dashboard' => analyticsDashboard(),
]);
