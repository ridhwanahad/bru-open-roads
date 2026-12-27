# Optional online play proposal · approval pending

Guest mode stays free. All vehicles, services, XP and badges remain available offline. No network identity, email prompt or rank appears during guest play.

## Account and save flow

1. Add an optional "Back up my career" action in Career. Explain data use and retention before registration. Offer separate consent to publish a pseudonym and score. Use an isolated BRU origin for authenticated screens. Pages project paths under the same host share an origin.
2. Run a dedicated BRU API, SQLite database and SMTP relay on an existing self-hosted Linux server with HTTPS. No mandatory paid platform. Hosting, a domain, mail delivery and backups still require operator resources. Use separate credentials, storage, DNS and deployment from RA EDUSUITES. No changes to that project.
3. POST email over TLS from the registration form with autocomplete disabled. Clear it after submission. Never put it in URLs, telemetry, client saves or browser storage. Use uniform responses and per-address and IP throttling. Encrypt email server-side and index by keyed digest. Send a single-use verification link with a random token, store only its digest and expire after ten minutes. Require explicit confirmation before consuming. Rotate an opaque Secure, HttpOnly, SameSite session cookie on login. Enforce exact origin and CSRF checks. Provide logout, export and verified deletion.
4. GET /me/save returns a schema version and revision. PUT /me/save requires If-Match, schema validation, owner checks and size limits. On conflict show both timestamps and career totals, keep both versions until the player chooses. Keep guest data on sign-out without caching account data. Encrypt disks and off-host backups, test restore and expire backups after 30 days.

## Verified leaderboards

Only count authenticated server-issued missions. Bind each offer to the driver, route, reward rules, nonce, expiry and season. Validate ordered pickup and delivery, elapsed time, rate limits and movement against the road graph. Recompute pay, rating and XP on the server. Use a unique mission ID and one transaction to close the job and append its award. Never import ranked XP from guest saves or trust a submitted score. Flag suspicious runs for review. Client telemetry alone cannot prevent cheating.

GET /leaders returns opted-in aliases and verified XP, paginated by XP descending then earliest time reaching that total and stable public ID. Offer all-time and monthly UTC seasons, with the completion timestamp deciding the season. Preserve lifetime totals across monthly resets. Show empty, offline and unavailable states honestly. Test cross-account isolation, duplicate delivery, season rollover, opt-out, restore and deletion before launch.
