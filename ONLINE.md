# Driver accounts and cloud saves

## Free driver accounts on Pages

Guest play remains free. Local builds are offline by default. Guest saves use the browser and origin where you played. Clearing site data, closing a private window or changing devices can leave a local career unavailable.

Open **Back up or restore a career** at launch or **Telefon → Career** while parked. Select **Create free driver account** and store the private recovery code in a password manager. Confirm you saved the code to upload the first checkpoint, including your company name, BND, fleet, XP and journey. Use a fictional company name. Do not share the code or put it in a screenshot. Anyone with it can read, change or delete the cloud career. There is no email reset. If the code is lost but a local save survives, you can register a new driver with that save. Ranking history will stay with the original account.

After a refresh or on a different device, sign in with your code. On a returning account, check the two summaries. **Continue cloud career** replaces the current device copy after confirmation. **Back up this device** uploads the local career. Neither copy is replaced automatically at sign-in. The previous device keeps its local progress but its cloud session ends. Sign out before sharing a device. Local progress remains available to the next person. **Erase cloud game data** removes the code account, backup and ranked records permanently, leaving the local save.

While signed in and syncing, backups run after completed jobs and about every minute during active play. Wait for a successful backup before changing devices. Closing a tab can interrupt an upload. Offline or conflicting writes pause sync. Local checkpoints continue. A cloud request is limited to 256 KiB including metadata. Very long histories can eventually reach that limit.

## Backend and limits

Pages uses the dedicated BRU Open Roads Supabase Free project in Singapore. Only the public API URL and browser publishable key belong in `.env.pages`. Never share another app’s project, storage, credentials or mail service. For a new, empty installation apply the [driver](supabase/migrations/202612270001_bru.sql), [presence](supabase/migrations/202612280001_presence.sql) and [code account](supabase/migrations/20261228105737_driver_codes.sql) migrations once in order. Check existing migration names before applying changes. The hosted migration timestamps can differ. Keep `bru_private` outside exposed schemas. Never run tests/database.sql on a hosted project.

Code accounts use random server-generated secrets with 122 random bits. The database stores SHA-256 digests of the recovery code and the current 12-hour session. Signing in replaces the session. Recovery codes and sessions go in HTTPS request bodies only when needed. The game never saves them to browser storage. A system password manager or clipboard is outside the game. The public RPC has no owner parameter. Private functions check the session before accessing that driver's data. A rolling cap of 120 existing new code accounts per hour limits registrations across the project. Monitor storage, requests and egress on the Free plan. A signup flood can temporarily prevent new registrations. An interrupted signup can leave an empty account. No automatic paid upgrade is configured.

GitHub Pages projects under the same user domain share a browser origin. Trust only projects you control on that host. No external scripts are required. Account controls are disabled in frames. Use a dedicated origin before allowing other people to publish scripts on that host. Changing origins does not move local saves. To disable code accounts set **VITE_BRU_ACCOUNTS** to **off** and rebuild. To stop the endpoint immediately revoke execute on public.bru_code_driver(text,text,jsonb) from anon.

## Optional email mode

Email mode is separate from code accounts. The Pages build does not collect email or send messages. Only enable **VITE_BRU_ACCOUNTS=email** on a trusted dedicated origin with a verified sender, working OTP templates using `{{ .Token }}`, resend limits and tested recovery. The default Supabase mail service is restricted to project team members. Email login uses Supabase Auth, with the address and access token in memory only. Deleting game data in email mode does not delete the Auth login.

## Rankings

Joining is separate from signing in. The board shows pseudonymous driver IDs and a maximum of 50 entries for all time or the current UTC month. Leaving the board hides existing results. A ranked ride is a server-issued Bandar to Waterfront challenge. Pick up at the mosque stop, follow GPS through three mapped checkpoints and deliver within 30 minutes. Each completed ticket earns 100 ranking points. Only completed server tickets from signed-in drivers count. Guest XP, imported saves, daily bonuses and client-supplied scores cannot add points.

The database checks ownership, one outstanding ticket, issue rate, sequence, elapsed time and marker radius. It serialises each driver's submissions and prevents duplicate payouts. Positions are still reported by the browser. This is limited verification suitable for a casual board, with no continuous server simulation or bot detection. A refresh, missed checkpoint or connectivity loss can end the ranked attempt. The ordinary local job and BND fare still work.

## Optional private live count

Use the dedicated BRU project only. Each visit starts opted out. The checkbox works during guest play without signing in.

1. Confirm the presence migration is installed in the dedicated project.
2. GitHub Pages runs `npm run build -- --mode pages` with the public settings from `.env.pages`. VITE_BRU_PRESENCE is on and VITE_BRU_ACCOUNTS is codes. Both features are opt-in.
3. For a smoke test, opt in on the title screen, play for a minute, then run this query as the project owner in Supabase SQL Editor.

```sql
select estimated_visible_sessions, checked_at from bru_private.live_sessions;
```

4. Uncheck the option under Telefon → Tetapan and wait 90 seconds. In an otherwise empty project the count should return to zero. To disable reporting, set **VITE_BRU_PRESENCE** to **off** in `.env.pages`, rebuild, and revoke execute on public.bru_ping(integer) from anon for immediate server-side shutdown.

Opt-in is per page load. Every 30 seconds while visible and playing, the browser sends one random 16-bit slot number to the write-only public.bru_ping function with the publishable key. No account token, player name, GPS, career or persistent device identifier is sent with these requests. Supabase may process ordinary network metadata such as IP addresses. No reporting during the title screen, menus, hidden tabs or roadside emergencies.

The owner sees an estimate of consenting sessions active in the past 90 seconds. It cannot identify individual players or reconstruct earlier usage. Reloads and multiple tabs can overcount, while random collisions, opt-outs and unavailable connections can undercount. One timestamp remains per used slot until overwritten or cleared. The unlogged table is bounded to 65,536 slots. The public write endpoint can receive fabricated reports and consume request quota. Monitor usage and apply provider-side rate limits if needed. Keep the estimate separate from rewards and rankings.

## Verification

The PR workflow tests the production guest bundle with Chromium, a Pages build with intercepted session reports and a separate test-only build with intercepted Auth and RPC calls. The database suite runs the actual migration and security checks against a disposable PostgreSQL 16 instance with a minimal Auth schema. These checks cannot verify deployed Supabase settings, delivery, quota, cross-device latency or physical mobile performance.

The Pages browser suite also tests recovery in a second isolated Chromium context, previous-session rejection, both ranking views, credential storage and erasure. CI intercepts calls. Outside CI, running `BRU_LIVE_SMOKE=1 node tests/driver-codes.cjs` against a local Pages build on port 4174 creates and erases one test account on BRU. It submits no scores.
