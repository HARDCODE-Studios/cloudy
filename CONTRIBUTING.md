# Contributing to Cloudify

Thanks for considering a contribution. Small, focused changes to cloud education, accessibility, performance, security and reliability are welcome.

Use the [bug report](.github/ISSUE_TEMPLATE/bug_report.md) or [feature request](.github/ISSUE_TEMPLATE/feature_request.md) template when starting a public issue.

## Get started

1. Fork or branch from the public repository.
2. Follow the [local setup instructions](README.md#local-setup), using a separate database and local credentials. Never use production data, real accounts, or a shared deployment environment for development.
3. For a UI or cloud taxonomy change, compare existing reference examples and their source attribution. Do not add cloud photos unless you have permission to redistribute them.

## Check your changes

Run the syntax checks before opening a pull request. From the repository root in PowerShell:

~~~powershell
Get-ChildItem -Recurse -File -Filter *.php | ForEach-Object {
    php -l $_.FullName
    if ($LASTEXITCODE -ne 0) { throw "PHP syntax check failed: $($_.Name)" }
}
node --check assets/js/app.js
node --check sw.js
Get-Content manifest.webmanifest -Raw | ConvertFrom-Json | Out-Null
Get-Content assets/data/cloud-reference-manifest.json -Raw | ConvertFrom-Json | Out-Null
~~~

Also open the application at desktop and mobile screen sizes. For visual changes, confirm that capture/upload controls, cloud reference cards, and navigation remain usable. A change to AI analysis or Cloud Bank storage needs appropriate local test data, including failure cases such as invalid responses, rejected uploads, or failed writes. Avoid calling a live paid Gemini API unless you intend to test it with your own development key.

## Open a pull request

Explain the problem, what changed, and how you tested it. Include a screenshot or recording for UI changes; do not expose another person's private observations, account details, location, credentials, or tokens. Keep reviews and change sets small enough to understand. Report security issues privately as described in [SECURITY.md](SECURITY.md).

By submitting a contribution, you agree that it may be distributed under the repository's [MIT license](LICENSE).
