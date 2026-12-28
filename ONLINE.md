# Driver accounts and cloud saves

Cloud features default to off. Guest play, achievements, daily bonuses and Continue Driving work without an account. The same browser and site origin are required to find a local career. Clearing site data removes both local copies. Closing a private window can do the same.

## Dedicated Supabase setup

Use a new BRU-only Free project in Singapore if available. Stop if the organisation has no free project slot. Do not share another application's project, credentials, database, storage or SMTP configuration. The repository contains no live project URL or keys.

1. Apply [the migration](supabase/migrations/202612270001_bru.sql) once to the empty project. Keep the private schema outside the exposed schema list. The authenticated public.bru_driver RPC is the only client entry point for career data. Never use the disposable CI setup in tests/database.sql against a hosted project.
2. Enable email OTP with signups and email confirmation enabled. Set the Magic Link and Confirm Signup email templates to show **{{ .Token }}** instead of links. Use a short code lifetime, resend limits and Auth rate limits. Disable anonymous sign-ins. Keep redirects limited to the intended game origin. Test real delivery using approved addresses. Supabase's default mail sender is restricted and may only deliver to team members. An independently configured SMTP sender is needed before opening registration to everyone. Check current free allowances. Never assume unlimited email delivery.
3. Use a dedicated trusted web origin for public sign-in. GitHub Pages project paths under a shared user domain share browser storage and the same origin. Keep untrusted scripts and other projects outside the sign-in origin. Keep cloud disabled on a shared host until the origin review is complete. Moving origins does not move browser data. Back up or explicitly transfer existing careers before moving players.
4. After the security and email checks, configure **BRU_SUPABASE_URL** (https:// followed by the 20-character project ref and .supabase.co) and **BRU_PUBLISHABLE_KEY** (sb_publishable_ prefix) as public GitHub repository variables for the Pages build. Local Vite builds use VITE_BRU_SUPABASE_URL and VITE_BRU_PUBLISHABLE_KEY. Never put a database password, service-role key, secret key or personal token in the build. Rebuild to change configuration. To turn off the client, unset the variables and rebuild. Revoke authenticated execute privileges on the RPC to disable server access.
5. Test with two unrelated accounts, independent devices, stale saves, expired codes and a real ranked drive before public rollout. Check free-tier quotas and configure independent backup and deletion procedures. No live email or project provisioning happens in CI.

## Player choices and privacy

Open **Telefon → Career**. Email codes handle both registration and recovery. The client keeps the address during verification and the access token during play in memory only. A reload requires verification again for cloud sync. Sign out on a shared device. The current career remains playable in the browser. Erase cloud game data removes the driver ID, cloud save and ranked records. It does not delete the Supabase Auth login. For full deletion, an administrator must verify the request and delete the Auth user. Foreign keys cascade to game data.

Verification of a new account backs up the device save. Returning drivers compare completed jobs, BND and XP before selecting the device or cloud copy. Accepting a copy replaces the other one. Automatic backups run about once a minute during play after that choice. Use Back up this device before changing devices. The server rejects stale revisions. A conflict or failed upload pauses automatic sync. Local autosaves continue. Cloud payloads are limited to 256 KiB including metadata. Local transaction histories can eventually exceed this size.

## Rankings

Joining is separate from signing in. The board shows pseudonymous driver IDs and a maximum of 50 entries for all time or the current UTC month. Leaving the board hides existing results. A ranked ride is a server-issued Bandar to Waterfront challenge. Pick up at the mosque stop, follow GPS through three mapped checkpoints and deliver within 30 minutes. Each completed ticket earns 100 ranking points. Only authenticated server records count. Guest XP, imported saves, daily bonuses and client-supplied scores cannot add points.

The database checks ownership, one outstanding ticket, issue rate, sequence, elapsed time and marker radius. It serialises each driver's submissions and prevents duplicate payouts. Positions are still reported by the browser. This is limited verification suitable for a casual board, with no continuous server simulation or bot detection. A refresh, missed checkpoint or connectivity loss can end the ranked attempt. The ordinary local job and BND fare still work.

## Optional private live count

Use the dedicated BRU project only. The feature is disabled by default. It works with guest play even when account sign-in is disabled.

1. Check that the BRU driver migration above is already installed in the intended project. Apply [the presence migration](supabase/migrations/202612280001_presence.sql) once. Keep `bru_private` outside API-exposed schemas. Never run tests/database.sql on a hosted project.
2. In GitHub Actions repository variables, set **BRU_ACCOUNTS** to **off** for a count-only launch. Set **BRU_SUPABASE_URL** and **BRU_PUBLISHABLE_KEY** as above, and **BRU_PRESENCE** to **on**. Rebuild the Pages site. Do not enable accounts until the sign-in and origin checks above pass.
3. For a smoke test, opt in on the title screen, play for a minute, then run this query as the project owner in Supabase SQL Editor.

```sql
select estimated_visible_sessions, checked_at from bru_private.live_sessions;
```

4. Uncheck the option under Telefon → Tetapan and wait 90 seconds. In an otherwise empty project the count should return to zero. To disable reporting, remove **BRU_PRESENCE**, rebuild, and revoke execute on public.bru_ping(integer) from anon for immediate server-side shutdown.

Opt-in is per page load. Every 30 seconds while visible and playing, the browser sends one random 16-bit slot number to the write-only public.bru_ping function with the publishable key. No account token, player name, GPS, career or persistent device identifier is sent with these requests. Supabase may process ordinary network metadata such as IP addresses. No reporting during the title screen, menus, hidden tabs or roadside emergencies.

The owner sees an estimate of consenting sessions active in the past 90 seconds. It cannot identify individual players or reconstruct earlier usage. Reloads and multiple tabs can overcount, while random collisions, opt-outs and unavailable connections can undercount. One timestamp remains per used slot until overwritten or cleared. The unlogged table is bounded to 65,536 slots. The public write endpoint can receive fabricated reports and consume request quota. Monitor usage and apply provider-side rate limits if needed. Keep the estimate separate from rewards and rankings.

## Verification

The PR workflow tests the production guest bundle with Chromium and a separate test-only build with intercepted Auth and RPC calls. The database suite runs the actual migration and security checks against a disposable PostgreSQL 16 instance with a minimal Auth schema. These checks cannot verify deployed Supabase settings, delivery, quota, cross-device latency or physical mobile performance.
