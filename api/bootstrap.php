<?php

declare(strict_types=1);

// Capture stray warnings/notices so api/*.php responses stay valid JSON.
if (ob_get_level() === 0) {
    ob_start();
}

// Do not print HTML warnings into API responses (breaks JSON parsing in the browser).
ini_set('display_errors', '0');

require_once dirname(__DIR__) . '/app/helpers.php';

register_shutdown_function(static function (): void {
    $err = error_get_last();
    if ($err === null) {
        return;
    }

    if (!in_array($err['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) {
        return;
    }

    if (headers_sent()) {
        return;
    }

    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    echo json_encode([
        'ok' => false,
        'message' => 'The server stopped while processing this request (PHP fatal error). Check the host PHP error log.',
    ], JSON_UNESCAPED_SLASHES);
});

if (!appInstalled()) {
    jsonResponse([
        'ok' => false,
        'message' => 'The app has not been installed yet. Open install.php first.',
    ], 503);
}
