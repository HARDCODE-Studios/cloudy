<?php

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

try {
@set_time_limit(180);
@ini_set('max_execution_time', '180');

requirePostMethod();

// When POST exceeds post_max_size, PHP empties $_POST/$_FILES; check Content-Length first so we return JSON instead of a CSRF error.
$contentLength = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
$postMaxBytes = iniSizeToBytes((string) ini_get('post_max_size'));
if ($contentLength > 0 && $postMaxBytes > 0 && $contentLength > $postMaxBytes) {
    jsonResponse([
        'ok' => false,
        'message' => 'This upload is larger than PHP post_max_size (' . ini_get('post_max_size') . '). On nginx/PHP-FPM, .htaccess does not apply; set post_max_size and upload_max_filesize to at least ' . MAX_UPLOAD_MB . 'M in php.ini or the pool, and raise nginx client_max_body_size if needed.',
    ], 413);
}

verifyCsrfToken();
rateLimit('analyze', 30, 300);

if (!isset($_FILES['cloud_image'])) {
    jsonResponse(['ok' => false, 'message' => 'Please choose a cloud photo first.'], 422);
}

$file = $_FILES['cloud_image'];

$error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);

if ($error !== UPLOAD_ERR_OK) {
    if ($error === UPLOAD_ERR_INI_SIZE) {
        $message = 'This file is larger than the server allows (PHP upload limit). Try a smaller image, or raise upload_max_filesize / post_max_size to match MAX_UPLOAD_MB in your PHP config.';
    } elseif ($error === UPLOAD_ERR_FORM_SIZE) {
        $message = 'This file is larger than the form allows. Try a smaller image.';
    } elseif ($error === UPLOAD_ERR_PARTIAL) {
        $message = 'The upload was interrupted. Please try again.';
    } elseif ($error === UPLOAD_ERR_NO_FILE) {
        $message = 'Please choose a cloud photo first.';
    } else {
        $message = 'The upload failed. Please try a different image.';
    }

    jsonResponse(['ok' => false, 'message' => $message], 422);
}

$maxSize = MAX_UPLOAD_MB * 1024 * 1024;

if (($file['size'] ?? 0) > $maxSize) {
    jsonResponse(['ok' => false, 'message' => 'Image is too large. Keep it under ' . MAX_UPLOAD_MB . 'MB.'], 422);
}

$tmpPath = (string) $file['tmp_name'];
$originalName = trim((string) $file['name']);
$mimeType = (string) mime_content_type($tmpPath);
$allowed = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
    'image/gif' => 'gif',
    'image/heic' => 'heic',
    'image/heif' => 'heif',
];

if (!isset($allowed[$mimeType])) {
    jsonResponse(['ok' => false, 'message' => 'Use JPG, PNG, WEBP, HEIC, or HEIF images.'], 422);
}

$user = currentUser();
$filename = null;
$committedUploadPath = null;

try {
    $preparedImage = normalizeImageForVision($tmpPath, $mimeType, (int) ($file['size'] ?? 0));
} catch (Throwable $exception) {
    jsonResponse([
        'ok' => false,
        'message' => $exception->getMessage(),
    ], 422);
}

$storedMimeType = $preparedImage['mime_type'];
$storedExtension = $allowed[$storedMimeType] ?? $allowed[$mimeType];

if ($user) {
    ensureCloudSightingsEnhancements();
    $filename = uniqid('cloud_', true) . '.' . $storedExtension;
    $destination = dirname(__DIR__) . '/uploads/' . $filename;

    if ($preparedImage['normalized']) {
        if (@file_put_contents($destination, $preparedImage['binary']) === false) {
            jsonResponse(['ok' => false, 'message' => 'Could not store the uploaded image. Ensure the uploads directory exists and is writable.'], 500);
        }
    } elseif (!move_uploaded_file($tmpPath, $destination)) {
        jsonResponse(['ok' => false, 'message' => 'Could not store the uploaded image. Ensure the uploads directory exists and is writable.'], 500);
    }

    $committedUploadPath = $destination;
    $mimeType = $storedMimeType;
}

try {
    $analysis = analyzeCloudImage(base64_encode($preparedImage['binary']), $preparedImage['mime_type']);
} catch (Throwable $exception) {
    if ($committedUploadPath !== null && is_file($committedUploadPath)) {
        @unlink($committedUploadPath);
    }

    jsonResponse([
        'ok' => false,
        'message' => $exception->getMessage(),
    ], 502);
}

$saved = false;
$sighting = null;
if ($user && $filename !== null) {
    $sightingId = saveSighting((int) $user['id'], $filename, $originalName, $mimeType, $analysis);
    $stmt = db()->prepare('SELECT * FROM cloud_sightings WHERE id = :id LIMIT 1');
    $stmt->execute(['id' => $sightingId]);
    $row = $stmt->fetch();
    $sighting = $row ? sightingPayload($row) : null;
    $saved = true;
}

recordAnalyticsEvent('cloud_scan', [
    'user' => $user,
    'event_group' => 'analysis',
    'label' => $analysis['primary_cloud_type'] ?? 'Unknown cloud',
    'metric_key' => 'cloud_scans',
    'context' => [
        'saved' => $saved,
        'cloud_family' => $analysis['cloud_family'] ?? null,
        'confidence' => $analysis['confidence'] ?? null,
    ],
]);

if ($saved && $user) {
    recordAnalyticsEvent('sighting_saved', [
        'user' => $user,
        'event_group' => 'cloud_bank',
        'label' => $analysis['primary_cloud_type'] ?? $originalName,
        'metric_key' => 'sightings_saved',
        'context' => [
            'entry_kind' => 'analysis',
            'sighting_id' => $sighting['id'] ?? null,
        ],
    ]);
}

jsonResponse([
    'ok' => true,
    'message' => $saved ? 'Cloud sighting analyzed and saved to My Cloud Bank.' : 'Cloud sighting analyzed. Sign in to save it to My Cloud Bank.',
    'analysis' => $analysis,
    'saved' => $saved,
    'sighting' => $sighting,
]);
} catch (Throwable $exception) {
    error_log('Cloudify analysis failed: ' . $exception->getMessage());
    jsonResponse([
        'ok' => false,
        'message' => 'Cloud analysis could not be completed. Please try again.',
    ], 500);
}
