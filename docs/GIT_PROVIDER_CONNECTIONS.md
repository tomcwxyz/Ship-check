# Git provider connections (development preview)

Register a dedicated GitHub App at https://github.com/settings/apps/new:
- Name: Ship Check
- Homepage: https://check.good-ship.co.uk
- Callback: https://cloud-check.good-ship.co.uk/api/github/callback
- Setup: https://cloud-check.good-ship.co.uk/api/github/setup
- Request user authorisation during installation: off; redirect on installation update: on.
- Expire user authorisation tokens: on. Device flow and webhooks: off.
- Repository permissions: Contents read-only, Metadata read-only, all others none. No additional account/organisation permissions.
- Installation: any account. Recommend selected repositories.

Cloud server-only environment: SHIP_CHECK_GITHUB_APP_ID, SHIP_CHECK_GITHUB_APP_SLUG, SHIP_CHECK_GITHUB_CLIENT_ID, SHIP_CHECK_GITHUB_CLIENT_SECRET, SHIP_CHECK_GITHUB_APP_PRIVATE_KEY. Never expose secrets through NEXT_PUBLIC variables. Do not enable SHIP_CHECK_GITHUB_ENABLED=1 until code is reviewed and deployed for controlled testing. The connection flag exposes repository discovery. Set SHIP_CHECK_GITHUB_SCAN_ENABLED=1 separately only after applying migration 0010_private_repository_scan_quota.sql and verifying the Sandbox runtime, published Alpha 14 scanner and credentials. The optional public Playground flag NEXT_PUBLIC_SHIP_CHECK_PRIVATE_CHECKS_ENABLED=1 exposes a link to the authenticated Cloud flow; do not enable it before production testing. Production callback origin is fixed; preview testing requires a separately reviewed configuration, not a wildcard callback.

Discovery uses a Cloud-authenticated account, encrypted short-lived state and user-token cookies, and GitHub's user/installation repository intersection. No installation ID from the setup callback grants access. Branch selection revalidates the user/installation intersection and pins the commit. One-off private checks download a size-limited ZIP using a repository-scoped token, revoke that token best-effort, and run the existing scanner in a disposable sandbox without credentials. A durable three-attempt UTC-day account quota applies, including failed attempts. A successful complete inventory can be sent to the existing technology-monitoring service with explicit consent; automatic repository refresh, recurring grants and disconnect/revocation handling are still outstanding. Live credential, sandbox and report integration tests remain release gates. The cookie-based state must receive replay testing; GitHub authorization codes are single-use.

Provider identity is (provider, host, immutable repository ID), with branch/commit separate. Implement GitLab.com and Framagit using a shared GitLab adapter after verifying registration and read scope availability. Follow with Forgejo/Codeberg. Hosted arbitrary hosts are not allowed; local/CI workflows remain appropriate for self-hosted private network repositories.

Issues #107 and #109 track delivery. No additional database is planned.
