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

Cloud server-only environment: SHIP_CHECK_GITHUB_APP_ID, SHIP_CHECK_GITHUB_APP_SLUG, SHIP_CHECK_GITHUB_CLIENT_ID, SHIP_CHECK_GITHUB_CLIENT_SECRET, SHIP_CHECK_GITHUB_APP_PRIVATE_KEY. Never expose secrets through NEXT_PUBLIC variables. Do not enable SHIP_CHECK_GITHUB_ENABLED=1 until code is reviewed and deployed for controlled testing. Current feature flag exposes repository discovery only, not scanning or recurring monitoring. Production callback origin is fixed; preview testing requires a separately reviewed configuration, not a wildcard callback.

Discovery uses a Cloud-authenticated account, encrypted short-lived state and user-token cookies, and GitHub's user/installation repository intersection. No installation ID from the setup callback grants access. Recurring grants, branch selection, sandbox acquisition, per-account scan limits, monitoring jobs, revocation and deletion are outstanding release gates. The cookie-based state must receive replay testing; GitHub authorization codes are single-use.

Provider identity is (provider, host, immutable repository ID), with branch/commit separate. Implement GitLab.com and Framagit using a shared GitLab adapter after verifying registration and read scope availability. Follow with Forgejo/Codeberg. Hosted arbitrary hosts are not allowed; local/CI workflows remain appropriate for self-hosted private network repositories.

Issues #107 and #109 track delivery. No additional database is planned.
