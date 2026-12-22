# Cloudify

**Cloudy with a Chance of Details** is an installable, mobile-first cloud field guide powered by the Gemini API.

Cloudify turns a phone camera into a practical cloud-identification tool. It analyzes sky photos, returns structured observations, and lets signed-in users keep a personal Cloud Bank of sightings and annotated images.

[Try Cloudify](https://cloudy-with-a-chance-of-details.hardcode-studios.com/)

## Screenshots

<table>
  <tr>
    <td><strong>Desktop scanner</strong></td>
    <td><strong>Mobile PWA</strong></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/cloudify-desktop.png" alt="Cloudify desktop scanner with cloud photo upload." width="680"></td>
    <td valign="top"><img src="docs/screenshots/cloudify-mobile.png" alt="Cloudify on a mobile-sized screen with cloud genus reference cards and camera access." width="240"></td>
  </tr>
</table>

Actual public interface, captured without signing in or submitting a photo. Cloud reference photography is attributed below.

## Product highlights

- Gemini image understanding with validated structured JSON output
- Installable PWA with a standalone app shell, offline fallback, and responsive camera flow
- Personal Cloud Bank backed by PHP sessions and MySQL
- Shape Studio for annotating and exporting saved sightings
- Metric/imperial preferences, accessible controls, CSRF protection, and rate limiting
- Privacy-conscious server-side API integration; the Gemini key is never exposed to the browser

## Architecture

The intentionally lightweight stack uses PHP 8, MySQL, JavaScript/jQuery, CSS, a web app manifest, and a service worker. The browser sends the image to the same-origin PHP API, which normalizes it, requests a structured Gemini analysis, validates the result, and optionally stores the sighting for the signed-in user.

## Local setup

1. Serve the project through Apache or another PHP web server with PHP 8 and PDO MySQL enabled.
2. Copy `.env.example` to `.env` and set the local database details, `APP_URL` and `GEMINI_API_KEY`.
3. Create the database and import `database/schema.sql`.
4. Copy `storage/install.lock.example` to `storage/install.lock` and adjust the local application URL. Example:

```json
{
    "installed_at": "2026-01-01T00:00:00+00:00",
    "app_name": "Cloudify",
    "app_url": "http://localhost/cloudy",
    "default_user_email": ""
}
```

5. Open `index.php` and register the first account.

Use HTTPS outside local development so camera capture, secure sessions, and installation work reliably.

## PWA and Android TWA

Cloudify is a PWA today. It can also be distributed through Google Play as a Trusted Web Activity (TWA), which is a thin Android shell that displays the same hosted PWA full-screen.

To produce the Android release after choosing the final domain and package name:

1. Run a Lighthouse PWA/accessibility review against the production HTTPS URL.
2. Generate the Android wrapper with Bubblewrap or PWABuilder.
3. Add `/.well-known/assetlinks.json` using the final Android application ID and signing certificate SHA-256 fingerprint.
4. Verify Digital Asset Links, create the signed app bundle, and complete Play Console testing.

Those identity values are deliberately not committed as placeholders because a TWA only becomes trusted when they match the real signed package.

## Security note

Keep database credentials and API keys in `.env` or server environment variables. See [SECURITY.md](SECURITY.md) for responsible vulnerability reporting.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for local checks, contribution guidelines, and links to issue templates.

## License

MIT. See `LICENSE`.

## Gemini API

The integration uses `generateContent` with `gemini-3.5-flash-lite` by default (`GEMINI_VISION_MODEL`). If that model is overloaded, missing, or retired, the app falls back through cheaper live Flash models, then `gemini-helium`. Current references:

- [Gemini image understanding](https://ai.google.dev/gemini-api/docs/vision)
- [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output)
- [Gemini API pricing](https://ai.google.dev/pricing)

## Reference image attribution

The optimized cloud-genus photographs in `assets/img/reference/` are curated from the IMGW-PIB `cloud_atlas_imgw_genera_samples.zip` dataset published with Kopeć, Duniec, Bochenek, and Figurski, *Artificial neural networks in automatic image classifications of cloud from ground-based observations using deep learning models* (2024). They are reused under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Original filenames and the full source URL are recorded in `assets/data/cloud-reference-manifest.json`.
