<?php

declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$user = requireAuth();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    jsonResponse([
        'ok' => true,
        'user' => $user,
        'csrf_token' => csrfToken(),
    ]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrfToken();
    rateLimit('profile-update', 20, 900);

    $data = requestData();
    $name = trim((string) ($data['name'] ?? ''));
    $bio = trim((string) ($data['bio'] ?? ''));
    $homeRegion = trim((string) ($data['home_region'] ?? ''));
    $heightUnit = trim((string) ($data['height_unit'] ?? 'metric'));
    $temperatureUnit = trim((string) ($data['temperature_unit'] ?? 'metric'));

    if ($name === '') {
        jsonResponse(['ok' => false, 'message' => 'Name is required.'], 422);
    }

    if (!in_array($heightUnit, ['metric', 'imperial'], true) || !in_array($temperatureUnit, ['metric', 'imperial'], true)) {
        jsonResponse(['ok' => false, 'message' => 'Profile preferences are invalid.'], 422);
    }

    if (mb_strlen($name) > 120 || mb_strlen($bio) > 500 || mb_strlen($homeRegion) > 120) {
        jsonResponse(['ok' => false, 'message' => 'One of the profile fields is too long.'], 422);
    }

    $updated = updateProfile((int) $user['id'], $name, $bio, $homeRegion, $heightUnit, $temperatureUnit);
    recordAnalyticsEvent('profile_update', [
        'user' => $updated,
        'event_group' => 'account',
        'label' => $updated['email'] ?? $updated['name'],
        'metric_key' => 'profile_updates',
    ]);

    jsonResponse([
        'ok' => true,
        'message' => 'Profile updated.',
        'user' => $updated,
    ]);
}

jsonResponse(['ok' => false, 'message' => 'Method not allowed.'], 405);
