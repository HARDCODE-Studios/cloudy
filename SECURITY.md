# Security policy

Cloudify accepts uploaded images and may store personal cloud observations. Protecting that data and the project's API credentials is important.

## Reporting a vulnerability

Please do not post secrets, private observations, personal data, or exploitable details in a public issue or pull request.

Report a suspected vulnerability privately to `info@hardcode-studios.com`, with the subject `Cloudify security report`. Include:

- The affected repository version or commit and the relevant component.
- A description of the impact and the minimum steps to reproduce it in an environment you control.
- Redacted evidence, if helpful, and recommendations for mitigation.

Do not test against accounts or infrastructure you do not control. Use locally generated examples instead of private Cloud Bank records.

## Deployment guidance

Keep the Gemini API key, database credentials, application sessions, and uploaded private files out of Git. Use HTTPS in production. Review server-side access rules before hosting, and revoke any credentials accidentally exposed. The public repository is source code; it should not contain a production environment or personal cloud archive.
