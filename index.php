<?php

declare(strict_types=1);

require_once __DIR__ . '/app/config.php';

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

if (!appInstalled()) {
    header('Location: install.php');
    exit;
}

require_once __DIR__ . '/app/helpers.php';

$user = currentUser();
$csrfToken = csrfToken();
try {
    recordAnalyticsEvent('page_view', [
        'user' => $user,
        'event_group' => 'traffic',
        'label' => 'landing',
        'metric_key' => 'page_views',
        'context' => [
            'path' => $_SERVER['REQUEST_URI'] ?? '/',
        ],
    ]);
} catch (Throwable) {
    // Keep the home page usable even if analytics storage is temporarily unavailable.
}
?>
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#11334f">
    <meta name="description" content="Identify cloud types with Gemini and build a personal field archive from your phone.">
    <meta name="application-name" content="Cloudify">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="apple-mobile-web-app-title" content="Cloudify">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="color-scheme" content="light">
    <meta property="og:type" content="website">
    <meta property="og:title" content="Cloudify — Cloudy with a Chance of Details">
    <meta property="og:description" content="A Gemini-powered cloud field guide built as an installable progressive web app.">
    <meta property="og:image" content="<?= htmlspecialchars(rtrim(APP_URL, '/') . '/assets/img/cloudify-social.png') ?>">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="Cloudify — Cloudy with a Chance of Details">
    <meta name="twitter:card" content="summary_large_image">
    <title><?= htmlspecialchars(APP_NAME) ?> | <?= htmlspecialchars(APP_TAGLINE) ?></title>
    <link rel="manifest" href="manifest.webmanifest">
    <link rel="icon" href="assets/img/favicon-32.png?v=3" type="image/png" sizes="32x32">
    <link rel="icon" href="assets/img/favicon-16.png?v=3" type="image/png" sizes="16x16">
    <link rel="apple-touch-icon" href="assets/img/apple-touch-icon.png?v=3" sizes="180x180">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="<?= htmlspecialchars(assetUrl('assets/css/app.css')) ?>">
</head>
<body data-app-url="<?= htmlspecialchars(APP_URL) ?>" data-csrf-token="<?= htmlspecialchars($csrfToken) ?>" data-user='<?= json_encode($user, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT) ?>'>
    <a class="skip-link" href="#analyzeForm">Skip to cloud scanner</a>
    <div class="ambient ambient-one"></div>
    <div class="ambient ambient-two"></div>
    <main class="shell">
        <header class="hero glass" role="banner">
            <div class="hero-bar">
                <div class="brand">
                    <img class="brand-lockup" src="<?= htmlspecialchars(assetUrl('assets/img/cloudy-navbar-lockup.png')) ?>" alt="Cloudy with a Chance of Details">
                    <div class="brand-copy">
                        <h1 class="hero-title"><?= htmlspecialchars(APP_NAME) ?></h1>
                        <p class="eyebrow hero-eyebrow"><?= htmlspecialchars(APP_TAGLINE) ?></p>
                    </div>
                    <p class="hero-copy brand-copy-secondary">
                        Point your phone at the sky, identify cloud types with Gemini, and keep every sighting in your own field archive.
                    </p>
                </div>
                <div class="hero-nav">
                    <button
                        class="hero-menu-toggle"
                        id="heroMenuToggle"
                        type="button"
                        aria-expanded="false"
                        aria-controls="heroActions"
                        aria-label="Open navigation menu"
                    >
                        <span></span>
                        <span></span>
                        <span></span>
                    </button>
                    <aside class="hero-actions" id="heroActions">
                        <div class="hero-menu-primary">
                            <div class="hero-menu-item hidden" id="cloudBankMenuItem">
                                <button class="button button-secondary" id="cloudBankButton" type="button">
                                    <span class="button-icon" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M3 7a2 2 0 0 1 2-2h14v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"></path>
                                            <path d="M16 5v14"></path>
                                            <path d="M7 9h5"></path>
                                        </svg>
                                    </span>
                                    <span class="button-label">Cloud Bank</span>
                                </button>
                                <div class="hero-menu-preview hero-menu-preview-bank" id="cloudBankMenuPreview" aria-hidden="true"></div>
                            </div>
                            <div class="hero-menu-item hidden" id="analyticsMenuItem">
                                <button class="button button-secondary" id="analyticsButton" type="button">
                                    <span class="button-icon" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M4 19h16"></path>
                                            <path d="M7 15V9"></path>
                                            <path d="M12 15V5"></path>
                                            <path d="M17 15v-3"></path>
                                        </svg>
                                    </span>
                                    <span class="button-label">Analytics</span>
                                </button>
                                <div class="hero-menu-preview hero-menu-preview-analytics" id="analyticsMenuPreview" aria-hidden="true"></div>
                            </div>
                            <div class="hero-menu-item">
                                <button class="button button-secondary hero-auth-btn" data-open-modal="authModal">
                                    <span class="button-icon" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"></path>
                                            <circle cx="9.5" cy="7" r="4"></circle>
                                            <path d="M20 8v6"></path>
                                            <path d="M17 11h6"></path>
                                        </svg>
                                    </span>
                                    <span class="button-label">Sign in</span>
                                </button>
                            </div>
                            <div class="hero-menu-item hidden" id="profileMenuItem">
                                <button class="button button-secondary" id="profileButton" type="button" data-open-modal="profileModal">
                                    <span class="button-icon" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M20 21a8 8 0 0 0-16 0"></path>
                                            <circle cx="12" cy="8" r="4"></circle>
                                        </svg>
                                    </span>
                                    <span class="button-label">Profile</span>
                                </button>
                            </div>
                            <div class="hero-menu-item hidden" id="shapeStudioMenuItem">
                                <button class="button button-secondary" id="shapeStudioButton" type="button">
                                    <span class="button-icon" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M12 20h9"></path>
                                            <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"></path>
                                        </svg>
                                    </span>
                                    <span class="button-label">Shape Studio</span>
                                </button>
                            </div>
                            <div class="hero-menu-item hidden" id="logoutMenuItem">
                                <button class="button button-secondary" id="logoutButton" type="button">
                                    <span class="button-icon" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                                            <path d="M16 17l5-5-5-5"></path>
                                            <path d="M21 12H9"></path>
                                        </svg>
                                    </span>
                                    <span class="button-label">Sign Out</span>
                                </button>
                            </div>
                        </div>
                        <div class="hero-menu-footer">
                            <button class="button button-primary" id="installAppButton" hidden>
                                <span class="button-icon" aria-hidden="true">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M12 3v12"></path>
                                        <path d="M7 10l5 5 5-5"></path>
                                        <path d="M5 21h14"></path>
                                    </svg>
                                </span>
                                <span class="button-label">Install App</span>
                            </button>
                        </div>
                    </aside>
                </div>
            </div>
        </header>

        <section class="panel glass scanner-panel">
            <form id="analyzeForm" enctype="multipart/form-data">
                <input type="hidden" name="csrf_token" value="<?= htmlspecialchars($csrfToken, ENT_QUOTES, 'UTF-8') ?>">
                <label class="upload-zone" for="cloudImage">
                    <input id="cloudImage" name="cloud_image" type="file" accept="image/*">
                    <img id="imagePreview" alt="Cloud preview" hidden>
                    <div id="uploadPrompt">
                        <span class="upload-drop-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M12 16V4"></path>
                                <path d="m7 9 5-5 5 5"></path>
                                <path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"></path>
                            </svg>
                        </span>
                        <strong>Drop, take or choose a photo</strong>
                        <span class="upload-prompt-subtitle">Automatic analysis · Wide sky · Low glare</span>
                    </div>
                </label>
                <button class="button button-primary button-full analyze-btn-fallback" type="submit" id="analyzeButton" hidden>Try analysis again</button>
            </form>

            <div id="analysisPlaceholder" class="empty-state hidden">
                <strong>Your cloud guide will appear here</strong>
            </div>
            <div class="results-section">
                <article id="analysisCard" class="analysis-card" hidden></article>
                <section id="visualGuide" class="visual-guide" hidden></section>
            </div>
        </section>

        <section class="example-strip" id="starterExamples" aria-label="Cloud examples"></section>
    </main>

    <nav class="mobile-app-toolbar" aria-label="Quick actions">
        <button class="mobile-app-toolbar-button hidden" id="mobileShapeStudioButton" type="button" aria-label="Open Shape Studio">
            <span class="mobile-app-toolbar-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 20h9"></path>
                    <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"></path>
                </svg>
            </span>
            <span class="mobile-app-toolbar-label">Studio</span>
        </button>
        <button class="mobile-app-toolbar-button mobile-app-toolbar-button-primary" id="mobileCameraButton" type="button" aria-label="Take a picture">
            <span class="mobile-app-toolbar-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4 8a2 2 0 0 1 2-2h2l1.3-2h5.4L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"></path>
                    <circle cx="12" cy="13" r="3.5"></circle>
                </svg>
            </span>
            <span class="mobile-app-toolbar-label">Camera</span>
        </button>
        <button class="mobile-app-toolbar-button hidden" id="mobileCloudBankButton" type="button" aria-label="Open Cloud Bank">
            <span class="mobile-app-toolbar-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 7a2 2 0 0 1 2-2h14v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"></path>
                    <path d="M16 5v14"></path>
                    <path d="M7 9h5"></path>
                </svg>
            </span>
            <span class="mobile-app-toolbar-label">Cloud Bank</span>
        </button>
    </nav>

    <div class="bank-overlay hidden" id="cloudBankOverlay" aria-hidden="true">
        <section class="bank-shell glass">
            <div class="bank-overlay-header">
                <div class="bank-overlay-heading">
                    <p class="eyebrow">Archive</p>
                    <h2 class="bank-overlay-title">My Cloud Bank</h2>
                </div>
                <div class="bank-overlay-actions">
                    <span class="profile-pill" id="profilePill"><?= $user ? htmlspecialchars($user['name']) : 'Guest mode' ?></span>
                </div>
            </div>
            <div class="cloud-bank-toolbar" id="cloudBankToolbar">
                <button class="button button-secondary active" type="button" data-cloud-bank-filter="all">All Clouds</button>
                <button class="button button-secondary" type="button" data-cloud-bank-filter="edits">My Edits</button>
                <button class="button button-secondary" type="button" data-cloud-bank-filter="studio">Studio Saves</button>
                <button class="button button-secondary" type="button" data-cloud-bank-filter="ai">AI Clouds</button>
            </div>

            <div id="guestPrompt" class="empty-state <?= $user ? 'hidden' : '' ?>">
                Create an account to save sightings, build a timeline, and revisit favorite formations.
            </div>

            <div id="cloudBank" class="cloud-bank"></div>
        </section>
    </div>

    <div class="modal-backdrop hidden" id="modalBackdrop">
        <section class="modal hidden" id="authModal" aria-hidden="true">
            <button class="modal-close" type="button" data-close-modal>&times;</button>
            <div class="modal-tabs">
                <button class="tab active" type="button" data-auth-tab="login">Sign In</button>
                <button class="tab" type="button" data-auth-tab="register">Create Account</button>
            </div>

            <form id="loginForm" class="auth-form">
                <h3>Welcome back</h3>
                <label>
                    <span>Email</span>
                    <input type="email" name="email" autocomplete="username" required>
                </label>
                <label>
                    <span>Password</span>
                    <input type="password" name="password" autocomplete="current-password" required>
                </label>
                <button class="button button-primary button-full" type="submit">Sign In</button>
            </form>

            <form id="registerForm" class="auth-form hidden">
                <h3>Start your Cloud Bank</h3>
                <label>
                    <span>Name</span>
                    <input type="text" name="name" autocomplete="name" required>
                </label>
                <label>
                    <span>Email</span>
                    <input type="email" name="email" autocomplete="email" required>
                </label>
                <label>
                    <span>Password</span>
                    <input type="password" name="password" autocomplete="new-password" minlength="8" required>
                </label>
                <button class="button button-primary button-full" type="submit">Create Account</button>
            </form>
        </section>

        <section class="modal modal-alert hidden" id="alertModal" aria-hidden="true">
            <button class="modal-close" type="button" data-close-modal>&times;</button>
            <p class="eyebrow">Notice</p>
            <h3 id="alertTitle">Message</h3>
            <p id="alertMessage"></p>
            <button class="button button-primary button-full" type="button" data-close-modal>Close</button>
        </section>

        <section class="modal modal-confirm hidden" id="confirmModal" aria-hidden="true">
            <button class="modal-close" type="button" data-close-modal>&times;</button>
            <p class="eyebrow">Confirm</p>
            <h3 id="confirmTitle">Delete sighting?</h3>
            <p id="confirmMessage">This will remove the image and its cloud details from your Cloud Bank.</p>
            <div class="confirm-actions">
                <button class="button button-secondary" type="button" data-close-modal>Cancel</button>
                <button class="button button-primary" type="button" id="confirmActionButton">Delete</button>
            </div>
        </section>

        <section class="modal hidden" id="profileModal" aria-hidden="true">
            <button class="modal-close" type="button" data-close-modal>&times;</button>
            <p class="eyebrow">Profile</p>
            <h3>Cloud watcher settings</h3>
            <form id="profileForm" class="auth-form">
                <label>
                    <span>Name</span>
                    <input type="text" name="name" id="profileName" autocomplete="name" required>
                </label>
                <label>
                    <span>Home region</span>
                    <input type="text" name="home_region" id="profileRegion" autocomplete="address-level2" placeholder="Johannesburg, South Africa">
                </label>
                <label>
                    <span>Cloud bio</span>
                    <textarea name="bio" id="profileBio" rows="5" placeholder="What do you love spotting in the sky?"></textarea>
                </label>
                <label>
                    <span>Height units</span>
                    <select name="height_unit" id="profileHeightUnit">
                        <option value="metric">Kilometres</option>
                        <option value="imperial">Feet</option>
                    </select>
                </label>
                <label>
                    <span>Temperature units</span>
                    <select name="temperature_unit" id="profileTemperatureUnit">
                        <option value="metric">Celsius</option>
                        <option value="imperial">Fahrenheit</option>
                    </select>
                </label>
                <button class="button button-primary button-full" type="submit">Save Profile</button>
            </form>
        </section>

        <section class="modal modal-wide hidden" id="analyticsModal" aria-hidden="true">
            <button class="modal-close" type="button" data-close-modal>&times;</button>
            <p class="eyebrow">Developer Analytics</p>
            <h3>App pulse at a glance</h3>
            <div class="analytics-grid" id="analyticsSummaryGrid">
                <article class="analytics-card analytics-card-highlight">
                    <span class="analytics-label">Registered users</span>
                    <strong class="analytics-value" id="analyticsRegisteredUsers">0</strong>
                    <span class="analytics-meta" id="analyticsUsersMeta">0 signups in the last 7 days</span>
                </article>
                <article class="analytics-card">
                    <span class="analytics-label">User logins</span>
                    <strong class="analytics-value" id="analyticsUserLogins">0</strong>
                    <span class="analytics-meta" id="analyticsLoginsMeta">0 in the last 24 hours</span>
                </article>
                <article class="analytics-card">
                    <span class="analytics-label">Cloud scans</span>
                    <strong class="analytics-value" id="analyticsCloudScans">0</strong>
                    <span class="analytics-meta" id="analyticsScansMeta">0 in the last 24 hours</span>
                </article>
                <article class="analytics-card">
                    <span class="analytics-label">Page views</span>
                    <strong class="analytics-value" id="analyticsPageViews">0</strong>
                    <span class="analytics-meta" id="analyticsViewsMeta">0 in the last 24 hours</span>
                </article>
            </div>
            <div class="analytics-strip">
                <article class="analytics-mini-card">
                    <span class="analytics-mini-label">24h activity</span>
                    <strong class="analytics-mini-value" id="analyticsEventsToday">0</strong>
                    <span class="analytics-mini-meta" id="analyticsActiveUsersToday">0 active users</span>
                </article>
                <article class="analytics-mini-card">
                    <span class="analytics-mini-label">7 day signups</span>
                    <strong class="analytics-mini-value" id="analyticsSignups7d">0</strong>
                    <span class="analytics-mini-meta" id="analyticsRecentSignins7d">0 logins in 7 days</span>
                </article>
                <article class="analytics-mini-card">
                    <span class="analytics-mini-label">Saved interactions</span>
                    <strong class="analytics-mini-value" id="analyticsSavedInteractions">0</strong>
                    <span class="analytics-mini-meta" id="analyticsSavedInteractionsMeta">Studio, AI, and bank saves</span>
                </article>
            </div>
            <div class="analytics-panels">
                <section class="analytics-panel">
                    <div class="analytics-panel-heading">
                        <div>
                            <p class="eyebrow">Recent events</p>
                            <h4>Latest interactions</h4>
                        </div>
                        <span class="analytics-panel-meta" id="analyticsGeneratedAt">Waiting for data</span>
                    </div>
                    <div class="analytics-event-list" id="analyticsRecentEvents">
                        <div class="analytics-empty">Recent app activity will appear here.</div>
                    </div>
                </section>
                <section class="analytics-panel">
                    <div class="analytics-panel-heading">
                        <div>
                            <p class="eyebrow">New users</p>
                            <h4>Newest accounts</h4>
                        </div>
                    </div>
                    <div class="analytics-user-list" id="analyticsRecentUsers">
                        <div class="analytics-empty">New signups will appear here.</div>
                    </div>
                </section>
            </div>
            <p class="analytics-note">This panel is only shown to developer accounts and auto-creates its tracking tables the first time it runs.</p>
        </section>

        <section class="modal modal-wide hidden" id="sightingDetailModal" aria-hidden="true">
            <button class="modal-close" type="button" data-close-modal>&times;</button>
            <div id="sightingDetailContent"></div>
        </section>

        <section class="modal modal-wide shape-studio-modal hidden" id="shapeStudioModal" aria-hidden="true">
            <button class="modal-close" type="button" data-close-modal>&times;</button>
            <div class="shape-studio-shell">
                <div class="shape-studio-picker-view" id="shapeStudioPickerView">
                    <div class="shape-studio-header">
                        <div>
                            <p class="eyebrow">Shape Studio</p>
                            <h3>Pick a cloud</h3>
                        </div>
                        <div class="shape-studio-view-toggle">
                            <button class="button button-secondary active" type="button" data-shape-picker-view="stack">Stack</button>
                            <button class="button button-secondary" type="button" data-shape-picker-view="grid">Grid</button>
                        </div>
                    </div>
                    <p class="shape-studio-note">Swipe through recent pictures or switch to the grid. Tap a picture to start drawing.</p>
                    <div class="shape-studio-picker-carousel-shell" id="shapeStudioCarouselShell">
                        <button class="shape-studio-carousel-arrow" type="button" id="shapeStudioPrevButton" aria-label="Show previous cloud">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M15 18l-6-6 6-6"></path>
                            </svg>
                        </button>
                        <div class="shape-studio-picker-carousel" id="shapeStudioList"></div>
                        <button class="shape-studio-carousel-arrow" type="button" id="shapeStudioNextButton" aria-label="Show next cloud">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M9 18l6-6-6-6"></path>
                            </svg>
                        </button>
                    </div>
                    <div class="shape-studio-picker-footer">
                        <div class="shape-studio-picker-meta" id="shapeStudioPickerMeta"></div>
                        <button class="button button-primary" type="button" id="shapeStudioChooseButton">Open In Studio</button>
                    </div>
                </div>

                <div class="shape-studio-editor-view hidden" id="shapeStudioEditorView">
                    <div class="shape-studio-floating shape-studio-floating-left">
                        <div class="shape-dropdown" data-shape-dropdown="thickness">
                            <button class="shape-dropdown-trigger shape-studio-tool-trigger" type="button" id="shapeStudioBrushDropdownButton" aria-expanded="false" aria-label="Choose line thickness">
                                <span class="shape-dropdown-icon" aria-hidden="true">
                                    <span class="shape-stroke-preview shape-stroke-preview-active" id="shapeStudioBrushPreview"></span>
                                </span>
                                <span class="shape-dropdown-label" id="shapeStudioBrushLabel">Medium</span>
                                <span class="shape-dropdown-caret" aria-hidden="true"></span>
                            </button>
                            <div class="shape-dropdown-menu" id="shapeStudioBrushDropdown">
                                <button class="shape-dropdown-option shape-thickness-option" type="button" data-stroke-width="3" data-thickness-label="Fine">
                                    <span class="shape-stroke-preview" style="--stroke-preview-size: 3px;"></span>
                                </button>
                                <button class="shape-dropdown-option shape-thickness-option active" type="button" data-stroke-width="6" data-thickness-label="Medium">
                                    <span class="shape-stroke-preview" style="--stroke-preview-size: 6px;"></span>
                                </button>
                                <button class="shape-dropdown-option shape-thickness-option" type="button" data-stroke-width="12" data-thickness-label="Bold">
                                    <span class="shape-stroke-preview" style="--stroke-preview-size: 12px;"></span>
                                </button>
                            </div>
                        </div>
                        <div class="shape-dropdown" data-shape-dropdown="color">
                            <button class="shape-dropdown-trigger shape-studio-tool-trigger" type="button" id="shapeStudioColorDropdownButton" aria-expanded="false" aria-label="Choose colour">
                                <span class="shape-color-chip" id="shapeStudioColorChip" aria-hidden="true"></span>
                                <span class="shape-dropdown-label">Colour</span>
                                <span class="shape-dropdown-caret" aria-hidden="true"></span>
                            </button>
                            <div class="shape-dropdown-menu shape-dropdown-menu-color" id="shapeStudioColorDropdown">
                                <div class="shape-color-presets">
                                    <button class="shape-color-option active" type="button" data-stroke-color="#ffb34d" aria-label="Sun gold"></button>
                                    <button class="shape-color-option" type="button" data-stroke-color="#11334f" aria-label="Sky ink"></button>
                                    <button class="shape-color-option" type="button" data-stroke-color="#ffffff" aria-label="Cloud white"></button>
                                    <button class="shape-color-option" type="button" data-stroke-color="#ff5d73" aria-label="Coral pink"></button>
                                    <button class="shape-color-option" type="button" data-stroke-color="#6dd3c7" aria-label="Aqua mint"></button>
                                    <button class="shape-color-option" type="button" data-stroke-color="#7f7cff" aria-label="Lavender blue"></button>
                                </div>
                                <label class="shape-color-hash">
                                    <span>Hex colour</span>
                                    <input type="text" id="shapeStudioColorInput" value="#ffb34d" placeholder="#ffb34d" maxlength="7">
                                </label>
                            </div>
                        </div>
                    </div>

                    <div class="shape-studio-floating shape-studio-floating-right">
                        <button class="shape-studio-icon-button" type="button" id="undoShapeStudioButton" aria-label="Undo">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M9 7 4 12l5 5"></path>
                                <path d="M4 12h10.5a5.5 5.5 0 1 1 0 11H11"></path>
                            </svg>
                        </button>
                        <button class="shape-studio-icon-button" type="button" id="redoShapeStudioButton" aria-label="Redo">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="m15 7 5 5-5 5"></path>
                                <path d="M20 12H9.5a5.5 5.5 0 1 0 0 11H13"></path>
                            </svg>
                        </button>
                        <button class="shape-studio-icon-button" type="button" id="panShapeStudioButton" aria-label="Move photo" aria-pressed="false">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M12 3v18"></path>
                                <path d="M3 12h18"></path>
                                <path d="m8 7 4-4 4 4"></path>
                                <path d="m8 17 4 4 4-4"></path>
                                <path d="m7 8-4 4 4 4"></path>
                                <path d="m17 8 4 4-4 4"></path>
                            </svg>
                        </button>
                        <button class="shape-studio-icon-button" type="button" id="resetShapeStudioViewButton" aria-label="Reset view">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M3 12a9 9 0 1 0 3-6.7"></path>
                                <path d="M3 3v6h6"></path>
                            </svg>
                        </button>
                        <button class="shape-studio-icon-button shape-studio-download-button" type="button" id="saveShapeStudioButton" aria-label="Save edited image to Cloud Bank">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                                <path d="M17 21v-8H7v8"></path>
                                <path d="M7 3v5h8"></path>
                            </svg>
                        </button>
                    </div>
                    <section class="shape-studio-canvas-panel">
                        <div class="shape-studio-stage" id="shapeStudioStage">
                            <div class="shape-studio-media" id="shapeStudioMedia">
                                <img id="shapeStudioImage" alt="Saved cloud for drawing">
                                <canvas id="shapeStudioCanvas"></canvas>
                            </div>
                        </div>
                    </section>
                </div>
            </div>
        </section>
    </div>

    <div class="toast-stack" id="toastStack" aria-live="polite" aria-atomic="true"></div>

    <script src="https://code.jquery.com/jquery-3.7.1.min.js" integrity="sha256-/JqT3SQfawRcv/BIHPThkBvs0OEvtFFmqPF/lYI/Cxo=" crossorigin="anonymous"></script>
    <script src="<?= htmlspecialchars(assetUrl('assets/js/app.js')) ?>"></script>
</body>
</html>
