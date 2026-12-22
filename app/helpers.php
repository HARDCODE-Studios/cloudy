<?php

declare(strict_types=1);

require_once __DIR__ . '/database.php';

function jsonResponse(array $payload, int $status = 200): never
{
    while (ob_get_level() > 0) {
        ob_end_clean();
    }

    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
    header('Expires: 0');
    $flags = JSON_UNESCAPED_SLASHES;
    if (defined('JSON_INVALID_UTF8_SUBSTITUTE')) {
        $flags |= JSON_INVALID_UTF8_SUBSTITUTE;
    }
    if (defined('JSON_PARTIAL_OUTPUT_ON_ERROR')) {
        $flags |= JSON_PARTIAL_OUTPUT_ON_ERROR;
    }

    $encoded = json_encode($payload, $flags);
    if ($encoded === false) {
        $encoded = json_encode([
            'ok' => false,
            'message' => 'Could not encode the response. Try again with a smaller image.',
        ], JSON_UNESCAPED_SLASHES);
    }

    echo $encoded;
    exit;
}

/**
 * Parse php.ini size values like "32M", "8G", or plain bytes.
 */
function iniSizeToBytes(string $value): int
{
    $value = trim($value);

    if ($value === '') {
        return 0;
    }

    $last = strtolower($value[strlen($value) - 1]);
    $num = (float) $value;

    if ($last === 'g') {
        return (int) ($num * 1024 * 1024 * 1024);
    }

    if ($last === 'm') {
        return (int) ($num * 1024 * 1024);
    }

    if ($last === 'k') {
        return (int) ($num * 1024);
    }

    return (int) $num;
}

function requestData(): array
{
    $contentType = $_SERVER['CONTENT_TYPE'] ?? '';

    if (str_contains($contentType, 'application/json')) {
        $raw = file_get_contents('php://input');
        $decoded = json_decode($raw ?: '[]', true);
        return is_array($decoded) ? $decoded : [];
    }

    return $_POST;
}

function basePath(string $path = ''): string
{
    return dirname(__DIR__) . ($path !== '' ? DIRECTORY_SEPARATOR . ltrim($path, DIRECTORY_SEPARATOR) : '');
}

/** Web path with a stable release cache key. */
function assetUrl(string $relativeWebPath): string
{
    $relativeWebPath = ltrim($relativeWebPath, '/');
    // Keep static assets ahead of any previously installed service-worker cache.
    $v = rawurlencode((defined('APP_BUILD') ? APP_BUILD : '1') . '-cloudy-logo-r4');

    return $relativeWebPath . '?v=' . $v;
}

function ensureStorageDirectories(): void
{
    $directories = [
        basePath('storage'),
        basePath('storage/rate_limits'),
    ];

    foreach ($directories as $directory) {
        if (!is_dir($directory)) {
            mkdir($directory, 0775, true);
        }
    }
}

function csrfToken(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }

    return (string) $_SESSION['csrf_token'];
}

function sessionDebugPayload(): array
{
    return [
        'name' => session_name(),
        'id_present' => session_id() !== '',
        'user_id_present' => !empty($_SESSION['user_id']),
        'cookie_present' => isset($_COOKIE[session_name()]),
        'cookie_path' => defined('SESSION_COOKIE_PATH') ? SESSION_COOKIE_PATH : (session_get_cookie_params()['path'] ?? ''),
        'cookie_secure' => defined('SESSION_COOKIE_SECURE') ? SESSION_COOKIE_SECURE : (bool) (session_get_cookie_params()['secure'] ?? false),
        'cookie_samesite' => defined('SESSION_COOKIE_SAMESITE') ? SESSION_COOKIE_SAMESITE : (session_get_cookie_params()['samesite'] ?? ''),
        'save_path_writable' => defined('SESSION_SAVE_PATH') ? is_writable(SESSION_SAVE_PATH) : is_writable((string) session_save_path()),
    ];
}

function shouldRegenerateSessionOnAuth(): bool
{
    return in_array(strtolower(trim((string) env('SESSION_REGENERATE_ON_AUTH', '1'))), ['1', 'true', 'yes', 'on'], true);
}

function verifyCsrfToken(): void
{
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? requestData()['csrf_token'] ?? '';

    if (!is_string($token) || $token === '' || !hash_equals(csrfToken(), $token)) {
        jsonResponse([
            'ok' => false,
            'message' => 'Your session token is missing or expired. Refresh and try again.',
        ], 419);
    }
}

function clientFingerprint(): string
{
    $sessionId = session_id();
    $sessionUserId = isset($_SESSION['user_id']) ? (string) $_SESSION['user_id'] : '';
    $csrf = isset($_SESSION['csrf_token']) ? (string) $_SESSION['csrf_token'] : '';
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $agent = $_SERVER['HTTP_USER_AGENT'] ?? 'unknown';

    // Prefer browser-session scoped identifiers so shared hosting/proxy IPs do not
    // accidentally combine unrelated visitors into the same rate-limit bucket.
    if ($sessionUserId !== '' || $sessionId !== '' || $csrf !== '') {
        return hash('sha256', $sessionUserId . '|' . $sessionId . '|' . $csrf . '|' . $agent);
    }

    return hash('sha256', $ip . '|' . $agent);
}

function rateLimit(string $key, int $maxAttempts, int $windowSeconds): void
{
    ensureStorageDirectories();

    $file = basePath('storage/rate_limits/' . hash('sha256', $key . '|' . clientFingerprint()) . '.json');
    $now = time();
    $timestamps = [];

    if (is_file($file)) {
        $existing = json_decode((string) file_get_contents($file), true);
        if (is_array($existing)) {
            $timestamps = array_values(array_filter($existing, static fn ($ts) => is_int($ts) && $ts > ($now - $windowSeconds)));
        }
    }

    if (count($timestamps) >= $maxAttempts) {
        $retryAfter = max(1, $windowSeconds - ($now - (int) $timestamps[0]));
        $waitMinutes = (int) ceil($retryAfter / 60);
        jsonResponse([
            'ok' => false,
            'message' => 'Too many requests just now. Please wait about ' . $waitMinutes . ' minute' . ($waitMinutes === 1 ? '' : 's') . ' and try again.',
        ], 429);
    }

    $timestamps[] = $now;
    file_put_contents($file, json_encode($timestamps));
}

function currentUser(): ?array
{
    if (empty($_SESSION['user_id'])) {
        return null;
    }

    try {
        ensureUserPreferenceColumns();
        ensureUserRoleColumns();
        syncKnownDeveloperUsers();

        $stmt = db()->prepare('SELECT id, name, email, bio, home_region, height_unit, temperature_unit, is_admin, is_dev, last_login_at, created_at FROM users WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => (int) $_SESSION['user_id']]);
        $user = $stmt->fetch();
    } catch (Throwable) {
        $stmt = db()->prepare('SELECT id, name, email, bio, home_region, created_at FROM users WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => (int) $_SESSION['user_id']]);
        $user = $stmt->fetch();

        if (is_array($user)) {
            $user['height_unit'] = 'metric';
            $user['temperature_unit'] = 'metric';
            $user['is_admin'] = false;
            $user['is_dev'] = false;
            $user['last_login_at'] = null;
        }
    }

    if (!$user) {
        return null;
    }

    $user['id'] = (int) $user['id'];
    $user['is_admin'] = (bool) ($user['is_admin'] ?? false);
    $user['is_dev'] = (bool) ($user['is_dev'] ?? false);
    $user['can_view_analytics'] = isDeveloperEmail((string) ($user['email'] ?? ''))
        || (bool) ($user['is_admin'] ?? false)
        || (bool) ($user['is_dev'] ?? false);

    return $user;
}

function requireAuth(): array
{
    $user = currentUser();

    if (!$user) {
        jsonResponse([
            'ok' => false,
            'message' => 'Please sign in to use My Cloud Bank.',
        ], 401);
    }

    return $user;
}

function developerEmails(): array
{
    static $emails = null;

    if (is_array($emails)) {
        return $emails;
    }

    $raw = preg_split('/[\s,;]+/', (string) DEV_ADMIN_EMAILS) ?: [];
    $emails = array_values(array_filter(array_map(
        static fn ($email) => strtolower(trim((string) $email)),
        $raw
    )));

    return $emails;
}

function isDeveloperEmail(string $email): bool
{
    $email = strtolower(trim($email));

    return $email !== '' && in_array($email, developerEmails(), true);
}

/**
 * Column / index checks use information_schema so they work with PDO native
 * prepared statements (ATTR_EMULATE_PREPARES false). SHOW ... LIKE :param is not
 * reliably supported as a server-side prepared statement on MariaDB/MySQL.
 */
function tableHasColumn(string $table, string $column): bool
{
    $table = preg_replace('/[^a-zA-Z0-9_]/', '', $table);
    $column = preg_replace('/[^a-zA-Z0-9_]/', '', $column);
    if ($table === '' || $column === '') {
        return false;
    }

    $stmt = db()->prepare(
        'SELECT 1 FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table AND COLUMN_NAME = :column
         LIMIT 1'
    );
    $stmt->execute(['table' => $table, 'column' => $column]);

    return (bool) $stmt->fetchColumn();
}

function tableHasIndex(string $table, string $indexName): bool
{
    $table = preg_replace('/[^a-zA-Z0-9_]/', '', $table);
    $indexName = preg_replace('/[^a-zA-Z0-9_]/', '', $indexName);
    if ($table === '' || $indexName === '') {
        return false;
    }

    $stmt = db()->prepare(
        'SELECT 1 FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table AND INDEX_NAME = :index_name
         LIMIT 1'
    );
    $stmt->execute(['table' => $table, 'index_name' => $indexName]);

    return (bool) $stmt->fetchColumn();
}

function ensureUserRoleColumns(): void
{
    static $ensured = false;

    if ($ensured) {
        return;
    }

    $columns = [
        'is_admin' => "ALTER TABLE users ADD COLUMN is_admin TINYINT(1) NOT NULL DEFAULT 0 AFTER temperature_unit",
        'is_dev' => "ALTER TABLE users ADD COLUMN is_dev TINYINT(1) NOT NULL DEFAULT 0 AFTER is_admin",
        'last_login_at' => 'ALTER TABLE users ADD COLUMN last_login_at TIMESTAMP NULL DEFAULT NULL AFTER is_dev',
    ];

    foreach ($columns as $name => $sql) {
        if (!tableHasColumn('users', $name)) {
            db()->exec($sql);
        }
    }

    $ensured = true;
}

function syncKnownDeveloperUsers(): void
{
    static $synced = false;

    if ($synced) {
        return;
    }

    ensureUserRoleColumns();
    $emails = developerEmails();

    if ($emails === []) {
        $synced = true;
        return;
    }

    $placeholders = [];
    $params = [];

    foreach ($emails as $index => $email) {
        $key = 'email_' . $index;
        $placeholders[] = ':' . $key;
        $params[$key] = $email;
    }

    $stmt = db()->prepare(
        'UPDATE users
         SET is_admin = 1, is_dev = 1
         WHERE LOWER(email) IN (' . implode(', ', $placeholders) . ')'
    );
    $stmt->execute($params);

    $synced = true;
}

function isDevUser(?array $user = null): bool
{
    $user ??= currentUser();

    if (!$user) {
        return false;
    }

    return (bool) ($user['can_view_analytics'] ?? false)
        || (bool) ($user['is_dev'] ?? false)
        || (bool) ($user['is_admin'] ?? false)
        || isDeveloperEmail((string) ($user['email'] ?? ''));
}

function requireDevUser(): array
{
    $user = requireAuth();

    if (!isDevUser($user)) {
        jsonResponse([
            'ok' => false,
            'message' => 'This analytics view is available to developer accounts only.',
        ], 403);
    }

    return $user;
}

function publicUploadUrl(string $filename): string
{
    $base = APP_URL !== '' ? rtrim(APP_URL, '/') : '';
    return $base . '/uploads/' . rawurlencode($filename);
}

function requirePostMethod(): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonResponse(['ok' => false, 'message' => 'Method not allowed.'], 405);
    }
}

function ensureAnalyticsInfrastructure(): void
{
    static $ensured = false;

    if ($ensured) {
        return;
    }

    db()->exec(
        'CREATE TABLE IF NOT EXISTS analytics_metrics (
            metric_key VARCHAR(80) NOT NULL PRIMARY KEY,
            metric_value BIGINT UNSIGNED NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )'
    );

    db()->exec(
        'CREATE TABLE IF NOT EXISTS analytics_events (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            user_id INT UNSIGNED NULL,
            event_type VARCHAR(80) NOT NULL,
            event_group VARCHAR(40) NOT NULL DEFAULT "app",
            event_label VARCHAR(190) NULL,
            context_json MEDIUMTEXT NULL,
            ip_hash CHAR(64) NULL,
            session_token CHAR(64) NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_analytics_events_created_at (created_at),
            INDEX idx_analytics_events_type_created_at (event_type, created_at),
            INDEX idx_analytics_events_user_created_at (user_id, created_at),
            CONSTRAINT fk_analytics_events_user
                FOREIGN KEY (user_id) REFERENCES users(id)
                ON DELETE SET NULL
        )'
    );

    $ensured = true;
}

function ensureCloudSightingsEnhancements(): void
{
    static $ensured = false;

    if ($ensured) {
        return;
    }

    $columns = [
        'custom_name' => 'ALTER TABLE cloud_sightings ADD COLUMN custom_name VARCHAR(160) NULL AFTER original_name',
        'markup_data' => 'ALTER TABLE cloud_sightings ADD COLUMN markup_data MEDIUMTEXT NULL AFTER custom_name',
        'source_sighting_id' => 'ALTER TABLE cloud_sightings ADD COLUMN source_sighting_id INT UNSIGNED NULL AFTER user_id',
        'entry_kind' => "ALTER TABLE cloud_sightings ADD COLUMN entry_kind VARCHAR(40) NOT NULL DEFAULT 'analysis' AFTER markup_data",
        'edit_tag' => 'ALTER TABLE cloud_sightings ADD COLUMN edit_tag VARCHAR(80) NULL AFTER entry_kind',
        'ai_prompt' => 'ALTER TABLE cloud_sightings ADD COLUMN ai_prompt TEXT NULL AFTER edit_tag',
        'detections_json' => 'ALTER TABLE cloud_sightings ADD COLUMN detections_json MEDIUMTEXT NULL AFTER label_color',
    ];

    foreach ($columns as $name => $sql) {
        if (!tableHasColumn('cloud_sightings', $name)) {
            db()->exec($sql);
        }
    }

    if (!tableHasIndex('cloud_sightings', 'idx_cloud_sightings_source')) {
        db()->exec('ALTER TABLE cloud_sightings ADD INDEX idx_cloud_sightings_source (source_sighting_id)');
    }

    db()->exec('ALTER TABLE cloud_sightings MODIFY precipitation_risk VARCHAR(255) NOT NULL');

    $ensured = true;
}

function ensureUserPreferenceColumns(): void
{
    static $ensured = false;

    if ($ensured) {
        return;
    }

    $columns = [
        'height_unit' => "ALTER TABLE users ADD COLUMN height_unit VARCHAR(20) NOT NULL DEFAULT 'metric' AFTER home_region",
        'temperature_unit' => "ALTER TABLE users ADD COLUMN temperature_unit VARCHAR(20) NOT NULL DEFAULT 'metric' AFTER height_unit",
    ];

    foreach ($columns as $name => $sql) {
        if (!tableHasColumn('users', $name)) {
            db()->exec($sql);
        }
    }

    $ensured = true;
}

function analyticsMetricDefaults(): array
{
    return [
        'page_views' => 0,
        'cloud_scans' => 0,
        'user_signups' => 0,
        'user_logins' => 0,
        'user_logouts' => 0,
        'profile_updates' => 0,
        'sightings_saved' => 0,
        'sightings_deleted' => 0,
        'studio_saves' => 0,
        'ai_saves' => 0,
    ];
}

function incrementAnalyticsMetric(string $metricKey, int $amount = 1): void
{
    ensureAnalyticsInfrastructure();

    $stmt = db()->prepare(
        'INSERT INTO analytics_metrics (metric_key, metric_value)
         VALUES (:metric_key, :metric_value)
         ON DUPLICATE KEY UPDATE metric_value = metric_value + VALUES(metric_value)'
    );
    $stmt->execute([
        'metric_key' => $metricKey,
        'metric_value' => max(1, $amount),
    ]);
}

function recordAnalyticsEvent(string $eventType, array $options = []): void
{
    ensureAnalyticsInfrastructure();

    $userId = null;
    if (isset($options['user']) && is_array($options['user'])) {
        $userId = (int) (($options['user']['id'] ?? 0) ?: 0);
    }
    if (isset($options['user_id'])) {
        $userId = (int) $options['user_id'];
    }

    $context = $options['context'] ?? null;
    $contextJson = is_array($context) && $context !== []
        ? json_encode($context, JSON_UNESCAPED_SLASHES)
        : null;

    $stmt = db()->prepare(
        'INSERT INTO analytics_events (user_id, event_type, event_group, event_label, context_json, ip_hash, session_token)
         VALUES (:user_id, :event_type, :event_group, :event_label, :context_json, :ip_hash, :session_token)'
    );
    $stmt->execute([
        'user_id' => $userId > 0 ? $userId : null,
        'event_type' => $eventType,
        'event_group' => (string) ($options['event_group'] ?? 'app'),
        'event_label' => ($options['label'] ?? null) ?: null,
        'context_json' => $contextJson,
        'ip_hash' => hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown')),
        'session_token' => session_id() !== '' ? hash('sha256', session_id()) : null,
    ]);

    $metricKey = trim((string) ($options['metric_key'] ?? ''));
    if ($metricKey !== '') {
        incrementAnalyticsMetric($metricKey);
    }
}

function analyticsTotals(): array
{
    ensureAnalyticsInfrastructure();

    $stmt = db()->query('SELECT metric_key, metric_value FROM analytics_metrics');
    $totals = analyticsMetricDefaults();
    $totals['registered_users'] = (int) db()->query('SELECT COUNT(*) FROM users')->fetchColumn();

    foreach ($stmt->fetchAll() as $row) {
        $key = (string) ($row['metric_key'] ?? '');
        if (array_key_exists($key, $totals)) {
            $totals[$key] = (int) ($row['metric_value'] ?? 0);
        }
    }

    return $totals;
}

function updateUserLastLogin(int $userId): void
{
    ensureUserPreferenceColumns();
    ensureUserRoleColumns();

    $stmt = db()->prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = :id');
    $stmt->execute(['id' => $userId]);
}

function analyticsCountSince(string $eventType, string $intervalSql): int
{
    ensureAnalyticsInfrastructure();

    $stmt = db()->prepare(
        "SELECT COUNT(*)
         FROM analytics_events
         WHERE event_type = :event_type
           AND created_at >= DATE_SUB(NOW(), INTERVAL {$intervalSql})"
    );
    $stmt->execute(['event_type' => $eventType]);

    return (int) $stmt->fetchColumn();
}

function analyticsDistinctUsersSince(string $intervalSql): int
{
    ensureAnalyticsInfrastructure();

    $stmt = db()->query(
        "SELECT COUNT(DISTINCT user_id)
         FROM analytics_events
         WHERE user_id IS NOT NULL
           AND created_at >= DATE_SUB(NOW(), INTERVAL {$intervalSql})"
    );

    return (int) $stmt->fetchColumn();
}

function analyticsEventsSince(string $intervalSql): int
{
    ensureAnalyticsInfrastructure();

    $stmt = db()->query(
        "SELECT COUNT(*)
         FROM analytics_events
         WHERE created_at >= DATE_SUB(NOW(), INTERVAL {$intervalSql})"
    );

    return (int) $stmt->fetchColumn();
}

function analyticsRecentEvents(int $limit = 20): array
{
    ensureAnalyticsInfrastructure();
    ensureUserRoleColumns();

    $limit = max(1, min(50, $limit));
    $stmt = db()->query(
        'SELECT e.id, e.user_id, e.event_type, e.event_group, e.event_label, e.context_json, e.created_at,
                u.name AS user_name, u.email AS user_email, u.is_admin, u.is_dev
         FROM analytics_events e
         LEFT JOIN users u ON u.id = e.user_id
         ORDER BY e.created_at DESC, e.id DESC
         LIMIT ' . $limit
    );

    return array_map(static function (array $row): array {
        $context = null;
        if (!empty($row['context_json'])) {
            $decoded = json_decode((string) $row['context_json'], true);
            $context = is_array($decoded) ? $decoded : null;
        }

        return [
            'id' => (int) $row['id'],
            'event_type' => (string) $row['event_type'],
            'event_group' => (string) $row['event_group'],
            'event_label' => $row['event_label'] ?: null,
            'created_at' => (string) $row['created_at'],
            'context' => $context,
            'user' => $row['user_id'] ? [
                'id' => (int) $row['user_id'],
                'name' => $row['user_name'] ?: 'Unknown user',
                'email' => $row['user_email'] ?: null,
                'is_admin' => (bool) ($row['is_admin'] ?? false),
                'is_dev' => (bool) ($row['is_dev'] ?? false),
            ] : null,
        ];
    }, $stmt->fetchAll());
}

function analyticsRecentUsers(int $limit = 8): array
{
    ensureUserRoleColumns();
    syncKnownDeveloperUsers();

    $limit = max(1, min(20, $limit));
    $stmt = db()->query(
        'SELECT id, name, email, created_at, last_login_at, is_admin, is_dev
         FROM users
         ORDER BY created_at DESC, id DESC
         LIMIT ' . $limit
    );

    return array_map(static function (array $row): array {
        return [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
            'email' => (string) $row['email'],
            'created_at' => (string) $row['created_at'],
            'last_login_at' => $row['last_login_at'] ?: null,
            'is_admin' => (bool) ($row['is_admin'] ?? false),
            'is_dev' => (bool) ($row['is_dev'] ?? false),
        ];
    }, $stmt->fetchAll());
}

function analyticsDashboard(): array
{
    return [
        'totals' => analyticsTotals(),
        'today' => [
            'events' => analyticsEventsSince('1 DAY'),
            'signups' => analyticsCountSince('user_signup', '1 DAY'),
            'logins' => analyticsCountSince('user_login', '1 DAY'),
            'scans' => analyticsCountSince('cloud_scan', '1 DAY'),
            'views' => analyticsCountSince('page_view', '1 DAY'),
            'active_users' => analyticsDistinctUsersSince('1 DAY'),
        ],
        'last_7_days' => [
            'events' => analyticsEventsSince('7 DAY'),
            'signups' => analyticsCountSince('user_signup', '7 DAY'),
            'logins' => analyticsCountSince('user_login', '7 DAY'),
            'scans' => analyticsCountSince('cloud_scan', '7 DAY'),
            'views' => analyticsCountSince('page_view', '7 DAY'),
            'active_users' => analyticsDistinctUsersSince('7 DAY'),
        ],
        'recent_events' => analyticsRecentEvents(24),
        'recent_users' => analyticsRecentUsers(8),
        'generated_at' => date(DATE_ATOM),
    ];
}

function cloudKnowledgeBase(): array
{
    return [
        'cirrus' => [
            'label' => 'Cirrus',
            'family' => 'High clouds',
            'altitude' => '6-13 km',
            'temperature' => '-40 to -20 C',
            'weather' => 'Usually fair now, but can signal a system approaching.',
            'color' => '#b7e3ff',
        ],
        'cirrostratus' => [
            'label' => 'Cirrostratus',
            'family' => 'High clouds',
            'altitude' => '6-12 km',
            'temperature' => '-35 to -15 C',
            'weather' => 'Can create halos and often precedes rain within a day.',
            'color' => '#d8edff',
        ],
        'cirrocumulus' => [
            'label' => 'Cirrocumulus',
            'family' => 'High clouds',
            'altitude' => '6-12 km',
            'temperature' => '-35 to -15 C',
            'weather' => 'Often brief and linked to upper-level instability.',
            'color' => '#d4f4ff',
        ],
        'altostratus' => [
            'label' => 'Altostratus',
            'family' => 'Middle clouds',
            'altitude' => '2-7 km',
            'temperature' => '-15 to 5 C',
            'weather' => 'Common ahead of widespread rain or snow.',
            'color' => '#9ec5ff',
        ],
        'altocumulus' => [
            'label' => 'Altocumulus',
            'family' => 'Middle clouds',
            'altitude' => '2-7 km',
            'temperature' => '-10 to 8 C',
            'weather' => 'Can hint at afternoon storms when seen on warm humid days.',
            'color' => '#8dd8ff',
        ],
        'stratus' => [
            'label' => 'Stratus',
            'family' => 'Low clouds',
            'altitude' => '0-2 km',
            'temperature' => '0 to 15 C',
            'weather' => 'Grey blanket cloud that can bring drizzle or mist.',
            'color' => '#9aa8bf',
        ],
        'stratocumulus' => [
            'label' => 'Stratocumulus',
            'family' => 'Low clouds',
            'altitude' => '0.5-2 km',
            'temperature' => '2 to 18 C',
            'weather' => 'Usually dry or lightly drizzly with broken low layers.',
            'color' => '#7f96b5',
        ],
        'nimbostratus' => [
            'label' => 'Nimbostratus',
            'family' => 'Low to middle clouds',
            'altitude' => '0.5-4 km',
            'temperature' => '0 to 10 C',
            'weather' => 'Long-lasting steady rain or snow cloud.',
            'color' => '#5f718f',
        ],
        'cumulus' => [
            'label' => 'Cumulus',
            'family' => 'Low clouds',
            'altitude' => '0.5-2 km base',
            'temperature' => '5 to 25 C',
            'weather' => 'Fair-weather puffs when shallow; growth can signal convection.',
            'color' => '#ffe08a',
        ],
        'cumulonimbus' => [
            'label' => 'Cumulonimbus',
            'family' => 'Vertical development',
            'altitude' => '0.5-12+ km',
            'temperature' => 'Warm base to very cold top',
            'weather' => 'Thunderstorm cloud with heavy rain, hail, lightning, or gusts.',
            'color' => '#ff8a65',
        ],
        'towering cumulus' => [
            'label' => 'Towering Cumulus',
            'family' => 'Vertical development',
            'altitude' => '0.5-8 km',
            'temperature' => '5 to 22 C near base',
            'weather' => 'Strong updraft cloud that can mature into thunderstorms.',
            'color' => '#ffc75f',
        ],
        'fog' => [
            'label' => 'Fog / Ground Cloud',
            'family' => 'Surface layer',
            'altitude' => 'At the surface',
            'temperature' => 'Often near dew point',
            'weather' => 'Low visibility and damp stable air at ground level.',
            'color' => '#cfd8dc',
        ],
    ];
}

function enrichCloudType(string $name): array
{
    $normalized = strtolower(trim($name));
    $knowledge = cloudKnowledgeBase();

    if (str_contains($normalized, 'congestus') || str_contains($normalized, 'towering cumulus')) {
        return $knowledge['towering cumulus'];
    }

    if (isset($knowledge[$normalized])) {
        return $knowledge[$normalized];
    }

    $keys = array_keys($knowledge);
    usort($keys, static fn (string $a, string $b): int => strlen($b) <=> strlen($a));
    foreach ($keys as $key) {
        if (str_contains($normalized, $key)) {
            return $knowledge[$key];
        }
    }

    return [
        'label' => ucwords($name),
        'family' => 'Unspecified family',
        'altitude' => 'Varies',
        'temperature' => 'Varies',
        'weather' => 'Conditions depend on local atmosphere and moisture profile.',
        'color' => '#94d2bd',
    ];
}

/**
 * @return array{x: float, y: float, width: float, height: float}
 */
function normalizeBbox(mixed $raw): array
{
    if (!is_array($raw)) {
        return ['x' => 0.0, 'y' => 0.0, 'width' => 1.0, 'height' => 1.0];
    }

    $x = (float) ($raw['x'] ?? 0);
    $y = (float) ($raw['y'] ?? 0);
    $w = (float) ($raw['width'] ?? $raw['w'] ?? 1);
    $h = (float) ($raw['height'] ?? $raw['h'] ?? 1);
    $x = max(0.0, min(0.999, $x));
    $y = max(0.0, min(0.999, $y));
    $maxWidth = max(0.001, 1.0 - $x);
    $maxHeight = max(0.001, 1.0 - $y);
    $w = max(min(0.02, $maxWidth), min($maxWidth, $w));
    $h = max(min(0.02, $maxHeight), min($maxHeight, $h));

    return ['x' => $x, 'y' => $y, 'width' => $w, 'height' => $h];
}

function cleanAnalysisText(mixed $raw, string $fallback, int $maxLength = 500): string
{
    if (!is_scalar($raw)) {
        return $fallback;
    }

    $text = trim((string) $raw);
    $text = preg_replace('/\s+/u', ' ', $text) ?? $text;
    if ($text === '') {
        return $fallback;
    }

    return mb_substr($text, 0, $maxLength);
}

function formatAnalysisNumber(float $value): string
{
    return rtrim(rtrim(number_format($value, 1, '.', ''), '0'), '.');
}

function normalizeHeightRangeValue(mixed $raw, string $fallback): string
{
    if (!is_array($raw)) {
        return cleanAnalysisText($raw, $fallback, 90);
    }

    $min = max(0.0, min(25.0, (float) ($raw['min_km'] ?? 0)));
    $max = max(0.0, min(25.0, (float) ($raw['max_km'] ?? $min)));
    [$min, $max] = $min <= $max ? [$min, $max] : [$max, $min];

    if (abs($max - $min) < 0.05) {
        return formatAnalysisNumber($min) . ' km above ground';
    }

    return formatAnalysisNumber($min) . ' to ' . formatAnalysisNumber($max) . ' km above ground';
}

function normalizeTemperatureRangeValue(mixed $raw, string $fallback): string
{
    if (!is_array($raw)) {
        return cleanAnalysisText($raw, $fallback, 90);
    }

    $min = max(-100.0, min(60.0, (float) ($raw['min_c'] ?? 0)));
    $max = max(-100.0, min(60.0, (float) ($raw['max_c'] ?? $min)));
    [$min, $max] = $min <= $max ? [$min, $max] : [$max, $min];

    if (abs($max - $min) < 0.05) {
        return formatAnalysisNumber($min) . ' C';
    }

    return formatAnalysisNumber($min) . ' to ' . formatAnalysisNumber($max) . ' C';
}

function normalizePrecipitationRiskValue(mixed $raw, string $fallback): string
{
    if (!is_array($raw)) {
        return cleanAnalysisText($raw, $fallback, 180);
    }

    $allowed = ['None', 'Low', 'Moderate', 'High', 'Severe'];
    $level = ucfirst(strtolower(cleanAnalysisText($raw['level'] ?? '', 'Moderate', 16)));
    if (!in_array($level, $allowed, true)) {
        $level = 'Moderate';
    }

    $probability = max(0, min(100, (int) ($raw['probability_percent'] ?? 50)));
    $rationale = cleanAnalysisText($raw['rationale'] ?? '', '', 140);

    return cleanAnalysisText($level . ' (' . $probability . '%)' . ($rationale !== '' ? ' - ' . $rationale : ''), 'Low to moderate', 255);
}

function normalizeLabelColor(mixed $raw, string $fallback): string
{
    if (!is_scalar($raw)) {
        return $fallback;
    }

    $color = trim((string) $raw);

    return preg_match('/^#[0-9a-f]{6}$/i', $color) ? strtolower($color) : $fallback;
}

/**
 * @return array<string, mixed>
 */
function normalizeCloudSlice(array $raw): array
{
    $primary = cleanAnalysisText($raw['primary_cloud_type'] ?? $raw['cloud_type'] ?? '', 'Unknown cloud', 80);
    $details = enrichCloudType($primary);
    $bbox = normalizeBbox($raw['bbox'] ?? []);

    return [
        'primary_cloud_type' => $details['label'],
        'cloud_family' => cleanAnalysisText($raw['cloud_family'] ?? '', $details['family'], 80),
        'confidence' => max(0, min(100, is_numeric($raw['confidence'] ?? null) ? (int) $raw['confidence'] : 70)),
        'description' => cleanAnalysisText($raw['description'] ?? '', 'A visual estimate based on the cloud shape, texture, and sky coverage in the uploaded image.', 420),
        'formation' => cleanAnalysisText($raw['formation'] ?? '', 'Forms when air cools to saturation and condenses around aerosols under the right stability conditions.', 420),
        'weather_outlook' => cleanAnalysisText($raw['weather_outlook'] ?? '', $details['weather'], 320),
        'height_range' => normalizeHeightRangeValue($raw['height_range'] ?? null, $details['altitude']),
        'estimated_temperature' => normalizeTemperatureRangeValue($raw['estimated_temperature'] ?? null, $details['temperature']),
        'precipitation_risk' => normalizePrecipitationRiskValue($raw['precipitation_risk'] ?? null, 'Low to moderate'),
        'interesting_fact' => cleanAnalysisText($raw['interesting_fact'] ?? '', 'Cloud identification is strongest when the horizon, texture, and sunlight are all visible.', 320),
        'label_color' => normalizeLabelColor($raw['label_color'] ?? '', $details['color']),
        'bbox' => $bbox,
    ];
}

function normalizeAnalysis(array $raw): array
{
    $sceneSummary = trim((string) ($raw['scene_summary'] ?? $raw['summary'] ?? ''));

    $clouds = [];
    if (isset($raw['clouds']) && is_array($raw['clouds'])) {
        foreach ($raw['clouds'] as $item) {
            if (is_array($item)) {
                $clouds[] = normalizeCloudSlice($item);
            }
        }
    }

    if ($clouds === []) {
        $legacy = $raw;
        if (!isset($legacy['bbox'])) {
            $legacy['bbox'] = ['x' => 0, 'y' => 0, 'width' => 1, 'height' => 1];
        }

        $clouds = [normalizeCloudSlice($legacy)];
    }

    $first = $clouds[0];
    // Keep scene copy in scene_summary only; the UI shows that in the Scene block and
    // uses description for the main paragraph (duplicate if both are the same string).
    $description = $first['description'];

    return [
        'scene_summary' => $sceneSummary,
        'primary_cloud_type' => $first['primary_cloud_type'],
        'cloud_family' => $first['cloud_family'],
        'confidence' => $first['confidence'],
        'description' => $description,
        'formation' => $first['formation'],
        'weather_outlook' => $first['weather_outlook'],
        'height_range' => $first['height_range'],
        'estimated_temperature' => $first['estimated_temperature'],
        'precipitation_risk' => $first['precipitation_risk'],
        'interesting_fact' => $first['interesting_fact'],
        'label_color' => $first['label_color'],
        'clouds' => $clouds,
    ];
}

/**
 * Extract a balanced {...} substring (respects JSON string rules for braces inside strings).
 */
function extractBalancedJsonSubstring(string $content): ?string
{
    $start = strpos($content, '{');
    if ($start === false) {
        return null;
    }

    $len = strlen($content);
    $depth = 0;
    $inString = false;
    $escape = false;
    $i = $start;

    while ($i < $len) {
        $c = $content[$i];

        if ($inString) {
            if ($escape) {
                if ($c === 'u' && $i + 4 < $len) {
                    $i += 4;
                }
                $escape = false;
            } elseif ($c === '\\') {
                $escape = true;
            } elseif ($c === '"') {
                $inString = false;
            }
            $i++;

            continue;
        }

        if ($c === '"') {
            $inString = true;
            $i++;

            continue;
        }

        if ($c === '{') {
            $depth++;
        } elseif ($c === '}') {
            $depth--;
            if ($depth === 0) {
                return substr($content, $start, $i - $start + 1);
            }
        }

        $i++;
    }

    return null;
}

function stripMarkdownJsonFence(string $content): string
{
    $content = trim($content);

    if ($content === '') {
        return $content;
    }

    // ```json ... ``` or ``` ... ```
    if (preg_match('/^```[a-zA-Z0-9]*\s*\R?(.+)\R?```\s*$/s', $content, $m)) {
        return trim($m[1]);
    }

    // Opening fence only (truncated response)
    if (preg_match('/^```[a-zA-Z0-9]*\s*\R?(.+)/s', $content, $m)) {
        $content = trim($m[1]);
    }

    return trim($content);
}

function extractJsonObject(string $content): ?array
{
    $content = stripMarkdownJsonFence($content);

    // Drop common preambles ("Here is the JSON:", etc.)
    if (preg_match('/\{/', $content, $m, PREG_OFFSET_CAPTURE)) {
        $pos = (int) $m[0][1];
        if ($pos > 0) {
            $content = substr($content, $pos);
        }
    }

    $jsonFlags = defined('JSON_INVALID_UTF8_IGNORE') ? JSON_INVALID_UTF8_IGNORE : 0;
    $decoded = json_decode($content, true, 512, $jsonFlags);
    if (is_array($decoded)) {
        return $decoded;
    }

    $json = extractBalancedJsonSubstring($content);
    if ($json !== null) {
        $decoded = json_decode($json, true, 512, $jsonFlags);
        if (is_array($decoded)) {
            return $decoded;
        }
    }

    return null;
}

function extractAssistantContent(mixed $content): ?string
{
    if (is_string($content)) {
        return trim($content);
    }

    if (is_array($content)) {
        $parts = [];

        foreach ($content as $item) {
            if (is_array($item) && isset($item['type'], $item['text']) && $item['type'] === 'text') {
                $parts[] = (string) $item['text'];
            }
        }

        $joined = trim(implode("\n", $parts));
        return $joined !== '' ? $joined : null;
    }

    return null;
}

function geminiAnalysisJsonSchema(): array
{
    $cloudProperties = [
        'primary_cloud_type' => ['type' => 'string', 'description' => 'The most specific standard cloud genus or species visible.'],
        'cloud_family' => ['type' => 'string', 'description' => 'High, middle, low, vertical-development, or surface cloud family.'],
        'confidence' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 100, 'description' => 'Identification confidence as an integer, without a percent sign.'],
        'description' => ['type' => 'string', 'description' => 'Concise visual evidence for this identification.'],
        'formation' => ['type' => 'string', 'description' => 'How this cloud forms, in one concise sentence.'],
        'weather_outlook' => ['type' => 'string', 'description' => 'Likely near-term weather implication, avoiding certainty.'],
        'height_range' => [
            'type' => 'object',
            'additionalProperties' => false,
            'properties' => [
                'min_km' => ['type' => 'number', 'minimum' => 0, 'maximum' => 25],
                'max_km' => ['type' => 'number', 'minimum' => 0, 'maximum' => 25],
            ],
            'required' => ['min_km', 'max_km'],
        ],
        'estimated_temperature' => [
            'type' => 'object',
            'additionalProperties' => false,
            'properties' => [
                'min_c' => ['type' => 'number', 'minimum' => -100, 'maximum' => 60],
                'max_c' => ['type' => 'number', 'minimum' => -100, 'maximum' => 60],
            ],
            'required' => ['min_c', 'max_c'],
        ],
        'precipitation_risk' => [
            'type' => 'object',
            'additionalProperties' => false,
            'properties' => [
                'level' => ['type' => 'string', 'enum' => ['None', 'Low', 'Moderate', 'High', 'Severe']],
                'probability_percent' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 100],
                'rationale' => ['type' => 'string'],
            ],
            'required' => ['level', 'probability_percent', 'rationale'],
        ],
        'interesting_fact' => ['type' => 'string', 'description' => 'One accurate, concise educational fact about this cloud type.'],
        'label_color' => ['type' => 'string', 'description' => 'A six-digit hex color such as #5b8def.'],
        'bbox' => [
            'type' => 'object',
            'additionalProperties' => false,
            'properties' => [
                'x' => ['type' => 'number', 'minimum' => 0, 'maximum' => 1],
                'y' => ['type' => 'number', 'minimum' => 0, 'maximum' => 1],
                'width' => ['type' => 'number', 'minimum' => 0, 'maximum' => 1],
                'height' => ['type' => 'number', 'minimum' => 0, 'maximum' => 1],
            ],
            'required' => ['x', 'y', 'width', 'height'],
        ],
    ];

    return [
        'type' => 'object',
        'additionalProperties' => false,
        'properties' => [
            'scene_summary' => ['type' => 'string'],
            'clouds' => [
                'type' => 'array',
                'minItems' => 1,
                'maxItems' => 8,
                'items' => [
                    'type' => 'object',
                    'additionalProperties' => false,
                    'properties' => $cloudProperties,
                    'required' => array_keys($cloudProperties),
                ],
            ],
        ],
        'required' => ['clouds'],
    ];
}

function geminiCandidateText(array $decoded): ?string
{
    $parts = $decoded['candidates'][0]['content']['parts'] ?? null;

    if (!is_array($parts)) {
        return null;
    }

    $text = [];

    foreach ($parts as $part) {
        if (is_array($part) && isset($part['text']) && is_string($part['text'])) {
            $text[] = $part['text'];
        }
    }

    $joined = trim(implode("\n", $text));

    return $joined !== '' ? $joined : null;
}

function geminiErrorMessage(array $decoded, string $fallback): string
{
    $message = trim((string) ($decoded['error']['message'] ?? $decoded['message'] ?? $fallback));
    $status = strtoupper(trim((string) ($decoded['error']['status'] ?? '')));
    $code = (int) ($decoded['error']['code'] ?? 0);

    if ($code === 401 || stripos($message, 'api key not valid') !== false || stripos($message, 'API_KEY_INVALID') !== false) {
        return 'The Gemini API key is missing or invalid. Add a valid GEMINI_API_KEY to your .env file.';
    }

    if ($code === 429 || $status === 'RESOURCE_EXHAUSTED' || stripos($message, 'quota') !== false || stripos($message, 'rate limit') !== false) {
        return 'Gemini rate limits or free-tier quota were reached. Please try again later or enable billing for higher limits.';
    }

    if ($code === 503 || $status === 'UNAVAILABLE' || stripos($message, 'high demand') !== false) {
        return 'The vision model is busy right now. Please try again in a moment.';
    }

    if (stripos($message, 'request entity too large') !== false || stripos($message, 'payload size') !== false) {
        return 'The uploaded photo was too large for Gemini. Please try a smaller image.';
    }

    return $message !== '' ? $message : 'The vision service rejected the request.';
}

function geminiNormalizeModelName(string $model): string
{
    $model = trim($model);

    if (str_starts_with($model, 'models/')) {
        $model = substr($model, 7);
    }

    return $model;
}

function geminiVisionFallbackModels(): array
{
    return [
        'gemini-flash-lite-latest',
        'gemini-3.5-flash-lite',
        'gemini-3.6-flash',
        'gemini-3.8-flash',
        'gemini-flash-latest',
        'gemini-helium',
    ];
}

function geminiVisionUnavailableCachePath(): string
{
    return basePath('storage/gemini-vision-unavailable.json');
}

function geminiUnavailableVisionModels(): array
{
    $path = geminiVisionUnavailableCachePath();

    if (!is_file($path)) {
        return [];
    }

    $decoded = json_decode((string) file_get_contents($path), true);

    if (!is_array($decoded)) {
        return [];
    }

    $now = time();
    $active = [];

    foreach ($decoded as $model => $until) {
        $name = geminiNormalizeModelName((string) $model);
        if ($name !== '' && (int) $until > $now) {
            $active[$name] = (int) $until;
        }
    }

    return $active;
}

function geminiMarkVisionModelUnavailable(string $model, int $seconds = 900): void
{
    $name = geminiNormalizeModelName($model);

    if ($name === '') {
        return;
    }

    $unavailable = geminiUnavailableVisionModels();
    $unavailable[$name] = time() + max(60, $seconds);
    $path = geminiVisionUnavailableCachePath();
    $dir = dirname($path);

    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }

    @file_put_contents($path, json_encode($unavailable, JSON_UNESCAPED_SLASHES));
}

function geminiVisionModelCandidates(): array
{
    $models = [];
    $configured = geminiNormalizeModelName((string) GEMINI_VISION_MODEL);

    if ($configured !== '') {
        $models[] = $configured;
    }

    foreach (geminiVisionFallbackModels() as $fallback) {
        $models[] = $fallback;
    }

    $unique = [];

    foreach ($models as $model) {
        $name = geminiNormalizeModelName($model);
        if ($name !== '' && !in_array($name, $unique, true)) {
            $unique[] = $name;
        }
    }

    $unavailable = geminiUnavailableVisionModels();
    $available = array_values(array_filter(
        $unique,
        static fn (string $model): bool => !isset($unavailable[$model])
    ));

    return $available !== [] ? $available : $unique;
}

function geminiModelUnavailable(int $httpCode, string $message, string $status = ''): bool
{
    $status = strtoupper(trim($status));

    if (in_array($httpCode, [404, 429, 503], true)) {
        return true;
    }

    if (in_array($status, ['NOT_FOUND', 'UNAVAILABLE', 'RESOURCE_EXHAUSTED'], true)) {
        return true;
    }

    $haystack = strtolower($message);

    foreach ([
        'not found',
        'not supported',
        'no longer available',
        'high demand',
        'overloaded',
        'unavailable',
        'try again later',
        'is not found',
    ] as $needle) {
        if (str_contains($haystack, $needle)) {
            return true;
        }
    }

    return false;
}

function shouldNormalizeImageForVision(string $tmpPath, string $mimeType, int $fileSize = 0): bool
{
    $supported = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    $info = @getimagesize($tmpPath);
    $targetBytes = max(256 * 1024, VISION_IMAGE_TARGET_KB * 1024);

    if (!is_array($info)) {
        return $fileSize > $targetBytes;
    }

    [$width, $height] = $info;
    $oversized = $fileSize > $targetBytes
        || $width > VISION_IMAGE_MAX_DIMENSION
        || $height > VISION_IMAGE_MAX_DIMENSION;

    if (!in_array($mimeType, $supported, true)) {
        return $oversized;
    }

    return $oversized;
}

function imageResourceFromUpload(string $tmpPath, string $mimeType): GdImage|false
{
    return match ($mimeType) {
        'image/jpeg' => @imagecreatefromjpeg($tmpPath),
        'image/png' => @imagecreatefrompng($tmpPath),
        'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($tmpPath) : false,
        'image/gif' => @imagecreatefromgif($tmpPath),
        default => false,
    };
}

function normalizeImageForVision(string $tmpPath, string $mimeType, int $fileSize = 0): array
{
    $original = @file_get_contents($tmpPath);

    if ($original === false) {
        throw new RuntimeException('Could not read the uploaded image.');
    }

    if (!extension_loaded('gd') || !shouldNormalizeImageForVision($tmpPath, $mimeType, $fileSize)) {
        return [
            'binary' => $original,
            'mime_type' => $mimeType,
            'normalized' => false,
        ];
    }

    $source = imageResourceFromUpload($tmpPath, $mimeType);

    if ($source === false) {
        return [
            'binary' => $original,
            'mime_type' => $mimeType,
            'normalized' => false,
        ];
    }

    $width = imagesx($source);
    $height = imagesy($source);
    $largestSide = max($width, $height, 1);
    $scale = min(1, VISION_IMAGE_MAX_DIMENSION / $largestSide);
    $targetWidth = max(1, (int) round($width * $scale));
    $targetHeight = max(1, (int) round($height * $scale));

    $canvas = imagecreatetruecolor($targetWidth, $targetHeight);

    if ($canvas === false) {
        imagedestroy($source);
        return [
            'binary' => $original,
            'mime_type' => $mimeType,
            'normalized' => false,
        ];
    }

    $background = imagecolorallocate($canvas, 255, 255, 255);
    imagefill($canvas, 0, 0, $background);
    imagecopyresampled($canvas, $source, 0, 0, 0, 0, $targetWidth, $targetHeight, $width, $height);

    $targetBytes = max(256 * 1024, VISION_IMAGE_TARGET_KB * 1024);
    $qualitySteps = [82, 74, 66, 58, 50, 42];
    $normalizedBinary = null;

    foreach ($qualitySteps as $quality) {
        ob_start();
        imagejpeg($canvas, null, $quality);
        $candidate = (string) ob_get_clean();

        if ($candidate === '') {
            continue;
        }

        $normalizedBinary = $candidate;

        if (strlen($candidate) <= $targetBytes) {
            break;
        }
    }

    imagedestroy($canvas);
    imagedestroy($source);

    if (!is_string($normalizedBinary) || $normalizedBinary === '') {
        return [
            'binary' => $original,
            'mime_type' => $mimeType,
            'normalized' => false,
        ];
    }

    return [
        'binary' => $normalizedBinary,
        'mime_type' => 'image/jpeg',
        'normalized' => true,
    ];
}

function analyzeCloudImage(string $base64Image, string $mimeType): array
{
    if (GEMINI_API_KEY === '') {
        throw new RuntimeException('Missing Gemini API key. Add GEMINI_API_KEY to your .env file.');
    }

    $instruction = 'Return one JSON object with scene_summary and clouds (1 to 8 entries). For each cloud, return: primary_cloud_type and cloud_family as concise strings; confidence as an integer from 0 to 100; description, formation, weather_outlook, and interesting_fact as concise factual strings; height_range as {"min_km": number, "max_km": number} above ground; estimated_temperature as {"min_c": number, "max_c": number}; precipitation_risk as {"level": "None|Low|Moderate|High|Severe", "probability_percent": integer 0-100, "rationale": string}; label_color as a six-digit hex color; and bbox as {"x", "y", "width", "height"} fractions from 0 to 1 with a top-left origin. Use a separate entry for each visually distinct region. If only one cloud type is present, return one entry whose bbox tightly frames it. Never put units or percent signs inside numeric values.';

    $lastRawContent = '';
    $lastFinishReason = null;
    $lastUnavailableMessage = '';
    $models = geminiVisionModelCandidates();

    foreach ($models as $modelIndex => $model) {
        $modelUnavailable = false;

        for ($attempt = 0; $attempt < 2; $attempt++) {
            $system = $attempt === 0
                ? 'You are a cloud identification assistant. Analyze the sky photo and reply with one JSON object only. Do not use markdown fences or extra commentary.'
                : 'You are a cloud identification assistant. Analyze the sky photo. Reply with ONLY one JSON object: no markdown, no code fences, no text before or after the JSON.';

            $parts = [
                [
                    'text' => $instruction,
                ],
                [
                    'inline_data' => [
                        'mime_type' => $mimeType,
                        'data' => $base64Image,
                    ],
                ],
            ];

            if ($attempt > 0) {
                $parts[] = [
                    'text' => 'Output only one JSON object from the instructions above. No markdown, no prose, no code fences.',
                ];
            }

            $payload = [
                'system_instruction' => [
                    'parts' => [
                        ['text' => $system],
                    ],
                ],
                'contents' => [
                    [
                        'role' => 'user',
                        'parts' => $parts,
                    ],
                ],
                'generationConfig' => [
                    'temperature' => 0.2,
                    'max_output_tokens' => 4096,
                    'response_mime_type' => 'application/json',
                ],
            ];

            $endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode($model) . ':generateContent';
            $ch = curl_init($endpoint);
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_HTTPHEADER => [
                    'x-goog-api-key: ' . GEMINI_API_KEY,
                    'Content-Type: application/json',
                ],
                CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_SLASHES),
                CURLOPT_TIMEOUT => 25,
            ]);

            if (defined('CURLOPT_SSL_OPTIONS') && defined('CURLSSLOPT_NATIVE_CA')) {
                curl_setopt($ch, CURLOPT_SSL_OPTIONS, CURLSSLOPT_NATIVE_CA);
            }

            $response = curl_exec($ch);
            $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);

            if ($response === false) {
                $error = curl_error($ch);
                curl_close($ch);
                $timedOut = stripos($error, 'timed out') !== false || stripos($error, 'timeout') !== false;
                if ($timedOut) {
                    geminiMarkVisionModelUnavailable($model, 180);
                    $lastUnavailableMessage = 'The vision model is busy right now. Please try again in a moment.';
                    $modelUnavailable = true;
                    error_log('vision: model timed out (' . $model . '): ' . $error);
                    break;
                }
                throw new RuntimeException('Vision API request failed: ' . $error);
            }

            curl_close($ch);

            $decoded = json_decode($response, true);

            if ($httpCode >= 400) {
                $rawMessage = is_array($decoded)
                    ? trim((string) ($decoded['error']['message'] ?? $decoded['message'] ?? ''))
                    : (is_string($response) ? trim($response) : '');
                $status = is_array($decoded) ? (string) ($decoded['error']['status'] ?? '') : '';
                $message = is_array($decoded)
                    ? geminiErrorMessage($decoded, $rawMessage !== '' ? $rawMessage : 'The vision service rejected the request.')
                    : 'The vision service rejected the request.';

                if (geminiModelUnavailable($httpCode, $rawMessage !== '' ? $rawMessage : $message, $status)) {
                    geminiMarkVisionModelUnavailable($model, $httpCode === 404 ? 3600 : 120);
                    $lastUnavailableMessage = $message;
                    $modelUnavailable = true;
                    error_log('vision: model unavailable (' . $model . ', HTTP ' . $httpCode . '): ' . $rawMessage);
                    break;
                }

                throw new RuntimeException($message);
            }

            $lastFinishReason = $decoded['candidates'][0]['finishReason'] ?? null;
            if ($lastFinishReason === 'MAX_TOKENS') {
                error_log('vision: assistant response truncated (finish_reason=length, model=' . $model . ', attempt=' . $attempt . ')');
            }

            if (!isset($decoded['candidates'][0]) && isset($decoded['promptFeedback']['blockReason'])) {
                throw new RuntimeException('Gemini blocked this image request. Please try a different cloud photo.');
            }

            $content = is_array($decoded) ? geminiCandidateText($decoded) : null;

            if (!is_string($content) || $content === '') {
                throw new RuntimeException('The vision service returned an empty response.');
            }

            $lastRawContent = $content;
            $parsed = extractJsonObject($content);

            if (is_array($parsed)) {
                return normalizeAnalysis($parsed);
            }

            error_log(
                'vision: JSON parse failed (model=' . $model . ', attempt=' . $attempt . ', finish=' . (string) $lastFinishReason . '): '
                . substr(preg_replace('/\s+/', ' ', $content), 0, 600)
            );
        }

        if ($modelUnavailable) {
            continue;
        }

        $hint = ($lastFinishReason === 'MAX_TOKENS')
            ? ' The model may have hit its output limit; try again or use a smaller photo.'
            : '';

        throw new RuntimeException(
            'The vision service returned text that could not be parsed as JSON.' . $hint . ' Please try again.'
        );
    }

    throw new RuntimeException(
        $lastUnavailableMessage !== ''
            ? $lastUnavailableMessage
            : 'The vision service is unavailable right now. Please try again later.'
    );
}

function saveSighting(int $userId, string $filename, string $originalName, string $mimeType, array $analysis, array $options = []): int
{
    ensureCloudSightingsEnhancements();
    $customName = trim((string) ($options['custom_name'] ?? ''));
    $markupData = $options['markup_data'] ?? null;
    $markupJson = is_array($markupData) ? json_encode($markupData, JSON_UNESCAPED_SLASHES) : null;
    $entryKind = trim((string) ($options['entry_kind'] ?? 'analysis')) ?: 'analysis';
    $editTag = trim((string) ($options['edit_tag'] ?? ''));
    $aiPrompt = trim((string) ($options['ai_prompt'] ?? ''));
    $sourceSightingId = isset($options['source_sighting_id']) ? (int) $options['source_sighting_id'] : null;

    $detectionsJson = null;
    if (isset($analysis['clouds']) && is_array($analysis['clouds']) && $analysis['clouds'] !== []) {
        $detectionsJson = json_encode([
            'scene_summary' => $analysis['scene_summary'] ?? '',
            'clouds' => $analysis['clouds'],
        ], JSON_UNESCAPED_SLASHES);
    }

    $stmt = db()->prepare(
        'INSERT INTO cloud_sightings
            (user_id, source_sighting_id, image_filename, original_name, custom_name, markup_data, entry_kind, edit_tag, ai_prompt, mime_type, primary_cloud_type, cloud_family, confidence, description, formation, weather_outlook, height_range, estimated_temperature, precipitation_risk, interesting_fact, label_color, detections_json)
         VALUES
            (:user_id, :source_sighting_id, :image_filename, :original_name, :custom_name, :markup_data, :entry_kind, :edit_tag, :ai_prompt, :mime_type, :primary_cloud_type, :cloud_family, :confidence, :description, :formation, :weather_outlook, :height_range, :estimated_temperature, :precipitation_risk, :interesting_fact, :label_color, :detections_json)'
    );

    $stmt->execute([
        'user_id' => $userId,
        'source_sighting_id' => $sourceSightingId ?: null,
        'image_filename' => $filename,
        'original_name' => $originalName,
        'custom_name' => $customName !== '' ? $customName : null,
        'markup_data' => $markupJson,
        'entry_kind' => $entryKind,
        'edit_tag' => $editTag !== '' ? $editTag : null,
        'ai_prompt' => $aiPrompt !== '' ? $aiPrompt : null,
        'mime_type' => $mimeType,
        'primary_cloud_type' => $analysis['primary_cloud_type'],
        'cloud_family' => $analysis['cloud_family'],
        'confidence' => $analysis['confidence'],
        'description' => $analysis['description'],
        'formation' => $analysis['formation'],
        'weather_outlook' => $analysis['weather_outlook'],
        'height_range' => $analysis['height_range'],
        'estimated_temperature' => $analysis['estimated_temperature'],
        'precipitation_risk' => $analysis['precipitation_risk'],
        'interesting_fact' => $analysis['interesting_fact'],
        'label_color' => $analysis['label_color'],
        'detections_json' => $detectionsJson,
    ]);

    return (int) db()->lastInsertId();
}

function decodeImageDataUrl(string $dataUrl): array
{
    if (!preg_match('/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i', $dataUrl, $matches)) {
        throw new RuntimeException('Invalid image data supplied.');
    }

    $mimeType = strtolower(trim($matches[1]));
    $allowed = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    if (!isset($allowed[$mimeType])) {
        throw new RuntimeException('Only JPG, PNG, and WEBP edits can be saved right now.');
    }

    $binary = base64_decode($matches[2], true);
    if ($binary === false) {
        throw new RuntimeException('Could not decode the edited image.');
    }

    return [
        'mime_type' => $mimeType,
        'extension' => $allowed[$mimeType],
        'binary' => $binary,
    ];
}

function updateProfile(int $userId, string $name, string $bio, string $homeRegion, string $heightUnit, string $temperatureUnit): array
{
    ensureUserPreferenceColumns();

    $stmt = db()->prepare(
        'UPDATE users
         SET name = :name,
             bio = :bio,
             home_region = :home_region,
             height_unit = :height_unit,
             temperature_unit = :temperature_unit
         WHERE id = :id'
    );
    $stmt->execute([
        'id' => $userId,
        'name' => $name,
        'bio' => $bio,
        'home_region' => $homeRegion,
        'height_unit' => $heightUnit,
        'temperature_unit' => $temperatureUnit,
    ]);

    $updated = currentUser();

    if (!$updated) {
        throw new RuntimeException('Could not load the updated profile.');
    }

    return $updated;
}

function sightingPayload(array $row): array
{
    $payload = [
        'id' => (int) $row['id'],
        'source_sighting_id' => isset($row['source_sighting_id']) ? (int) $row['source_sighting_id'] : null,
        'image_url' => publicUploadUrl($row['image_filename']),
        'original_name' => $row['original_name'],
        'custom_name' => $row['custom_name'] ?? null,
        'entry_kind' => $row['entry_kind'] ?? 'analysis',
        'edit_tag' => $row['edit_tag'] ?? null,
        'ai_prompt' => $row['ai_prompt'] ?? null,
        'primary_cloud_type' => $row['primary_cloud_type'],
        'cloud_family' => $row['cloud_family'],
        'confidence' => (int) $row['confidence'],
        'description' => $row['description'],
        'formation' => $row['formation'],
        'weather_outlook' => $row['weather_outlook'],
        'height_range' => $row['height_range'],
        'estimated_temperature' => $row['estimated_temperature'],
        'precipitation_risk' => $row['precipitation_risk'],
        'interesting_fact' => $row['interesting_fact'],
        'label_color' => $row['label_color'],
        'markup_data' => $row['markup_data'] ?? null,
        'detections' => null,
        'captured_at' => $row['created_at'],
    ];

    $detectionsRaw = $row['detections_json'] ?? null;
    if ($detectionsRaw !== null && $detectionsRaw !== '') {
        $decoded = json_decode((string) $detectionsRaw, true);
        $payload['detections'] = is_array($decoded) ? $decoded : null;
    }

    return $payload;
}
