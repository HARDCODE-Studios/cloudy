CREATE DATABASE IF NOT EXISTS cloud_classifier CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE cloud_classifier;

CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(190) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    bio VARCHAR(500) NULL,
    home_region VARCHAR(120) NULL,
    height_unit VARCHAR(20) NOT NULL DEFAULT 'metric',
    temperature_unit VARCHAR(20) NOT NULL DEFAULT 'metric',
    is_admin TINYINT(1) NOT NULL DEFAULT 0,
    is_dev TINYINT(1) NOT NULL DEFAULT 0,
    last_login_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS cloud_sightings (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    source_sighting_id INT UNSIGNED NULL,
    image_filename VARCHAR(255) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    custom_name VARCHAR(160) NULL,
    markup_data MEDIUMTEXT NULL,
    entry_kind VARCHAR(40) NOT NULL DEFAULT 'analysis',
    edit_tag VARCHAR(80) NULL,
    ai_prompt TEXT NULL,
    mime_type VARCHAR(120) NOT NULL,
    primary_cloud_type VARCHAR(120) NOT NULL,
    cloud_family VARCHAR(120) NOT NULL,
    confidence TINYINT UNSIGNED NOT NULL DEFAULT 0,
    description TEXT NOT NULL,
    formation TEXT NOT NULL,
    weather_outlook TEXT NOT NULL,
    height_range VARCHAR(120) NOT NULL,
    estimated_temperature VARCHAR(120) NOT NULL,
    precipitation_risk VARCHAR(255) NOT NULL,
    interesting_fact TEXT NOT NULL,
    label_color VARCHAR(20) NOT NULL DEFAULT '#94d2bd',
    detections_json MEDIUMTEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_cloud_sightings_source
        FOREIGN KEY (source_sighting_id) REFERENCES cloud_sightings(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_cloud_sightings_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS analytics_metrics (
    metric_key VARCHAR(80) NOT NULL PRIMARY KEY,
    metric_value BIGINT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS analytics_events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NULL,
    event_type VARCHAR(80) NOT NULL,
    event_group VARCHAR(40) NOT NULL DEFAULT 'app',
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
);
