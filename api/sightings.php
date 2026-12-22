<?php

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$user = requireAuth();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = db()->prepare('SELECT * FROM cloud_sightings WHERE user_id = :user_id ORDER BY created_at DESC');
    $stmt->execute(['user_id' => (int) $user['id']]);
    $rows = $stmt->fetchAll();

    jsonResponse([
        'ok' => true,
        'build' => APP_BUILD,
        'items' => array_map('sightingPayload', $rows),
    ]);
}

if ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
    verifyCsrfToken();
    parse_str($_SERVER['QUERY_STRING'] ?? '', $params);
    $id = (int) ($params['id'] ?? 0);

    if ($id < 1) {
        jsonResponse(['ok' => false, 'message' => 'Missing sighting id.'], 422);
    }

    $stmt = db()->prepare('SELECT image_filename FROM cloud_sightings WHERE id = :id AND user_id = :user_id LIMIT 1');
    $stmt->execute([
        'id' => $id,
        'user_id' => (int) $user['id'],
    ]);
    $row = $stmt->fetch();

    if (!$row) {
        jsonResponse(['ok' => false, 'message' => 'Cloud sighting not found.'], 404);
    }

    $delete = db()->prepare('DELETE FROM cloud_sightings WHERE id = :id AND user_id = :user_id');
    $delete->execute([
        'id' => $id,
        'user_id' => (int) $user['id'],
    ]);

    $filePath = dirname(__DIR__) . '/uploads/' . $row['image_filename'];

    if (is_file($filePath)) {
        unlink($filePath);
    }

    recordAnalyticsEvent('sighting_deleted', [
        'user' => $user,
        'event_group' => 'cloud_bank',
        'label' => $row['image_filename'] ?? ('sighting-' . $id),
        'metric_key' => 'sightings_deleted',
        'context' => [
            'sighting_id' => $id,
        ],
    ]);

    jsonResponse([
        'ok' => true,
        'message' => 'Cloud sighting removed from My Cloud Bank.',
    ]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrfToken();
    ensureCloudSightingsEnhancements();
    $payload = requestData();

    if (!is_array($payload)) {
        jsonResponse(['ok' => false, 'message' => 'Invalid saved edit payload.'], 422);
    }

    $sourceId = (int) ($payload['source_id'] ?? 0);
    $upload = $_FILES['edited_image'] ?? null;

    if ($sourceId < 1 || !$upload) {
        jsonResponse(['ok' => false, 'message' => 'A source cloud and edited image are required.'], 422);
    }

    $stmt = db()->prepare('SELECT * FROM cloud_sightings WHERE id = :id AND user_id = :user_id LIMIT 1');
    $stmt->execute([
        'id' => $sourceId,
        'user_id' => (int) $user['id'],
    ]);
    $source = $stmt->fetch();

    if (!$source) {
        jsonResponse(['ok' => false, 'message' => 'Original cloud sighting not found.'], 404);
    }

    if (($upload['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        jsonResponse(['ok' => false, 'message' => 'The edited cloud image upload failed.'], 422);
    }

    $tmpPath = (string) ($upload['tmp_name'] ?? '');
    $mimeType = is_file($tmpPath) ? (string) mime_content_type($tmpPath) : '';
    $allowed = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    if (!isset($allowed[$mimeType])) {
        jsonResponse(['ok' => false, 'message' => 'Only JPG, PNG, and WEBP studio saves are supported.'], 422);
    }

    $filename = uniqid('cloud_edit_', true) . '.' . $allowed[$mimeType];
    $destination = dirname(__DIR__) . '/uploads/' . $filename;

    if (!move_uploaded_file($tmpPath, $destination)) {
        jsonResponse(['ok' => false, 'message' => 'The edited cloud image could not be stored.'], 500);
    }

    $analysis = [
        'primary_cloud_type' => $source['primary_cloud_type'],
        'cloud_family' => $source['cloud_family'],
        'confidence' => (int) $source['confidence'],
        'description' => $source['description'],
        'formation' => $source['formation'],
        'weather_outlook' => $source['weather_outlook'],
        'height_range' => $source['height_range'],
        'estimated_temperature' => $source['estimated_temperature'],
        'precipitation_risk' => $source['precipitation_risk'],
        'interesting_fact' => $source['interesting_fact'],
        'label_color' => $source['label_color'],
    ];

    $entryKind = trim((string) ($payload['entry_kind'] ?? 'studio_edit')) ?: 'studio_edit';
    $editTag = trim((string) ($payload['edit_tag'] ?? ($entryKind === 'ai_edit' ? 'My AI Clouds' : 'My Studio')));
    $customName = trim((string) ($payload['custom_name'] ?? ''));
    $aiPrompt = trim((string) ($payload['ai_prompt'] ?? ''));
    $markupData = $payload['markup_data'] ?? null;
    if (is_string($markupData)) {
        $decodedMarkup = json_decode($markupData, true);
        $markupData = is_array($decodedMarkup) ? $decodedMarkup : [];
    }

    $newId = saveSighting(
        (int) $user['id'],
        $filename,
        trim((string) ($payload['original_name'] ?? ($source['original_name'] ?? 'edited-cloud.png'))),
        $mimeType,
        $analysis,
        [
            'custom_name' => $customName,
            'markup_data' => is_array($markupData) ? $markupData : [],
            'entry_kind' => $entryKind,
            'edit_tag' => $editTag,
            'ai_prompt' => $aiPrompt,
            'source_sighting_id' => $sourceId,
        ]
    );

    $stmt = db()->prepare('SELECT * FROM cloud_sightings WHERE id = :id AND user_id = :user_id LIMIT 1');
    $stmt->execute([
        'id' => $newId,
        'user_id' => (int) $user['id'],
    ]);
    $row = $stmt->fetch();

    recordAnalyticsEvent($entryKind === 'ai_edit' ? 'ai_save' : 'studio_save', [
        'user' => $user,
        'event_group' => 'cloud_bank',
        'label' => $customName !== '' ? $customName : ($source['primary_cloud_type'] ?? 'Saved cloud'),
        'metric_key' => $entryKind === 'ai_edit' ? 'ai_saves' : 'studio_saves',
        'context' => [
            'entry_kind' => $entryKind,
            'source_sighting_id' => $sourceId,
            'saved_sighting_id' => $newId,
        ],
    ]);
    recordAnalyticsEvent('sighting_saved', [
        'user' => $user,
        'event_group' => 'cloud_bank',
        'label' => $customName !== '' ? $customName : ($source['primary_cloud_type'] ?? 'Saved cloud'),
        'metric_key' => 'sightings_saved',
        'context' => [
            'entry_kind' => $entryKind,
            'source_sighting_id' => $sourceId,
            'saved_sighting_id' => $newId,
        ],
    ]);

    jsonResponse([
        'ok' => true,
        'message' => $entryKind === 'ai_edit' ? 'AI cloud saved to My Cloud Bank.' : 'Studio edit saved to My Cloud Bank.',
        'item' => $row ? sightingPayload($row) : null,
    ]);
}

if ($_SERVER['REQUEST_METHOD'] === 'PATCH') {
    verifyCsrfToken();
    ensureCloudSightingsEnhancements();
    parse_str($_SERVER['QUERY_STRING'] ?? '', $params);
    $id = (int) ($params['id'] ?? 0);

    if ($id < 1) {
        jsonResponse(['ok' => false, 'message' => 'Missing sighting id.'], 422);
    }

    $payload = json_decode(file_get_contents('php://input') ?: '{}', true);

    if (!is_array($payload)) {
        jsonResponse(['ok' => false, 'message' => 'Invalid sighting update payload.'], 422);
    }

    $customName = trim((string) ($payload['custom_name'] ?? ''));
    $customName = $customName !== ''
        ? (function_exists('mb_substr') ? mb_substr($customName, 0, 160) : substr($customName, 0, 160))
        : null;

    $markupData = $payload['markup_data'] ?? null;
    $markupJson = null;

    if ($markupData !== null) {
        if (!is_array($markupData)) {
            jsonResponse(['ok' => false, 'message' => 'Drawing data must be valid JSON.'], 422);
        }

        $markupJson = json_encode($markupData, JSON_UNESCAPED_SLASHES);
    }

    $update = db()->prepare(
        'UPDATE cloud_sightings
         SET custom_name = :custom_name, markup_data = :markup_data
         WHERE id = :id AND user_id = :user_id'
    );
    $update->execute([
        'custom_name' => $customName,
        'markup_data' => $markupJson,
        'id' => $id,
        'user_id' => (int) $user['id'],
    ]);

    $stmt = db()->prepare('SELECT * FROM cloud_sightings WHERE id = :id AND user_id = :user_id LIMIT 1');
    $stmt->execute([
        'id' => $id,
        'user_id' => (int) $user['id'],
    ]);
    $row = $stmt->fetch();

    if (!$row) {
        jsonResponse(['ok' => false, 'message' => 'Cloud sighting not found.'], 404);
    }

    recordAnalyticsEvent('sighting_updated', [
        'user' => $user,
        'event_group' => 'cloud_bank',
        'label' => $customName ?? ($row['primary_cloud_type'] ?? 'Saved cloud'),
        'context' => [
            'sighting_id' => $id,
            'has_markup' => $markupJson !== null,
        ],
    ]);

    jsonResponse([
        'ok' => true,
        'message' => 'Cloud details saved.',
        'item' => sightingPayload($row),
    ]);
}

jsonResponse(['ok' => false, 'message' => 'Method not allowed.'], 405);
