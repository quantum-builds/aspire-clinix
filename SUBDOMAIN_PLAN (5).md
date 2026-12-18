# Subdomain Plan: one subdomain per panel

Goal: serve each panel from its own subdomain on `theaspireclinic.com`, with one codebase and one deployment, HubSpot staying on the main domain, and no `vercel.app` address in any link a person or outside system uses. The app is on Vercel now and will move to EC2 later; the design must survive that move with DNS changes only.

| Subdomain | Serves | Login |
|---|---|---|
| `patient.theaspireclinic.com` | `src/app/(dashboards)/patient` (everything except `plan-selection`) | Shared with wellness |
| `wellness.theaspireclinic.com` | `src/app/(dashboards)/patient/plan-selection` plus the patient login, OTP and register pages | Shared with patient |
| `dentist.theaspireclinic.com` | `src/app/(dashboards)/dentist` | Separate |
| `admin.theaspireclinic.com` | `src/app/(dashboards)/clinic` (the admin panel folder is `clinic`, not `admin`) | Separate |
| `book.theaspireclinic.com` | The chooser page (`src/app/page.tsx`) and the QR redirects (`/go/*`) | None |
| `api.theaspireclinic.com` | `/api/*` for outside systems: Stripe and Dentally webhooks, server-to-self calls | None |
| `*.vercel.app` production URL | Redirects to the hosts above. `/api/*` and `/go/*` still answer as a safety net while on Vercel | |
| Vercel preview URLs | Everything, with `/patient`, `/dentist`, `/clinic` prefixes as today | Single login as today |

`www.theaspireclinic.com` and the apex stay on HubSpot. Nothing in this plan touches their DNS records.

---

## 1. What the code looks like today

These are the facts the plan is built on.

- **Next.js 14.2.18, App Router, `src/` folder.** The middleware file is `src/middleware.ts` and it stays `middleware.ts` (the `proxy.ts` rename only applies to Next 16).
- **A middleware already exists** (`src/middleware.ts`). It does all auth and role checks by path prefix: `/patient`, `/dentist`, `/clinic`. The generic middleware from the pasted chat cannot be dropped in; the subdomain logic has to be merged into this file.
- **`next.config.mjs` has redirects** for `/patient`, `/dentist`, `/clinic`, `/admin` to `…/appointments/upcoming`. Config redirects run before middleware and are not re-run after a middleware rewrite. So `dentist.theaspireclinic.com/` rewritten to `/dentist` would 404 (there is no `dentist/page.tsx` or `clinic/page.tsx`). The middleware must handle `/` on each panel host itself.
- **Auth is NextAuth v4, JWT sessions, credentials only** (`src/lib/auth.ts`). No cookie options are set, so the session cookie is host-only. No OAuth providers, so there are no callback URLs to register anywhere.
- **API calls from the browser are relative** (`axiosInstance` uses `API_BASE_URL`, which is not a `NEXT_PUBLIC_` var, so it is empty in the browser). Each subdomain will call its own `/api/*`, same origin. No CORS or cookie changes needed for the API.
- **The middleware matcher skips `/api/`**, so API routes are untouched on every host.
- **About 170 hardcoded path strings** like `"/patient/..."`, `"/dentist/..."`, `"/clinic/..."` across about 70 files (links, `router.push`, sidebar config).
- **Four different "base URL" env vars** build absolute links:
  - `NEXT_PUBLIC_APP_URL`: QR codes, Stripe return URLs, wellness emails
  - `NEXT_PUBLIC_API_BASE_URL`: referral and report email links
  - `API_BASE_URL`: server-side axios calls to the app's own API
  - `URL`: store checkout return URL
- **`usePathname()` is compared against prefixed paths** in `SideBar.tsx` (active menu item) and `WellnessTopActions.tsx`. Under a rewrite, `usePathname()` returns the browser path (without the prefix), so these comparisons would stop matching.
- **Public files** live in `public/assets` and `public/videos` and currently pass through the middleware.
- **`/go/[slug]`** is the public QR redirect. Printed QR codes encode `NEXT_PUBLIC_APP_URL/go/<slug>`.
- **`/403` has no page.** The middleware redirects dentists to `/403`, which currently 404s. Not caused by this work, but worth fixing while in the file.

---

## 2. Design decisions

### 2.1 Hosts come from env vars, not from parsing the hostname

Add host env vars and match the request host against them exactly:

- `NEXT_PUBLIC_PATIENT_HOST`
- `NEXT_PUBLIC_WELLNESS_HOST`
- `NEXT_PUBLIC_BOOK_HOST`
- `NEXT_PUBLIC_DENTIST_HOST`
- `NEXT_PUBLIC_ADMIN_HOST`

Reasons:

- If the vars are unset, the app behaves exactly as today. That makes the change safe to merge early and easy to roll back.
- Vercel preview URLs (`aspire-clinix-git-xyz.vercel.app`) have no subdomains. They keep working in path mode.
- Local, staging and production can each use different hostnames (`patient.aspire.test:3000`, `patient-staging.theaspireclinic.com`, `patient.theaspireclinic.com`).

### 2.2 The middleware translates paths at the edges; auth logic stays as it is

In `src/middleware.ts`:

1. **Start:** work out the panel from the host. Build the internal path by adding the prefix (`/appointments/upcoming` on the patient host becomes `/patient/appointments/upcoming`).
2. **Middle:** run the existing auth and role rules against the internal path. They do not change.
3. **End:** where the code returns `NextResponse.next()`, return a rewrite to the internal path instead. Where it redirects, strip the panel prefix from the target so the browser stays on clean URLs (`/login?redirectTo=…` instead of `/patient/login?redirectTo=…`).

Extra rules needed on a panel host:

| Request on a panel host | Behaviour |
|---|---|
| `/` | Redirect to that panel's landing path (replaces the `next.config.mjs` redirect, which will not fire) |
| Path already starts with the panel's own prefix (`patient.theaspireclinic.com/patient/x`) | Redirect to the clean path (`/x`). This is what keeps the 170 existing links working without edits |
| Path starts with another panel's prefix (`patient.theaspireclinic.com/clinic/x`) | Redirect to the right host (`admin.theaspireclinic.com/x`) |
| On the wellness host, prefixed paths the code still generates (`/patient/login?redirectTo=…`, `/patient/plan-selection/…`) | Redirect to the clean wellness URL (`/login?redirectTo=…`, `/…`), same idea as the row above |
| Shared paths: `/api`, `/go`, `/access`, `/403`, `/api-doc`, `/_next`, `/assets`, `/videos`, anything with a file extension | Pass through, no rewrite |

### 2.3 Sessions: patient and wellness share one login; dentist and admin are separate

A browser cookie can be limited to one host or shared with every subdomain of `theaspireclinic.com`. It cannot be shared with exactly two subdomains. So "patient and wellness share, the others do not" is built from two kinds of cookie:

| Host | Session cookie | Scope |
|---|---|---|
| `patient.` and `wellness.` | Own name, for example `aspire-patient.session-token` | `Domain=.theaspireclinic.com`, so both hosts receive it |
| `dentist.` | NextAuth default name | Host-only |
| `admin.` | NextAuth default name | Host-only |

Because the patient cookie has its own name, the dentist and admin hosts never read it, even though the browser sends it to them. The result:

- One OTP covers the dashboard and wellness booking. Sign-out on either signs out of both.
- Switching family member applies on both hosts.
- An admin can be logged into `admin.` and test as a patient on `patient.` in the same browser.
- Dentist and admin sessions never leave their own host.

**What this costs in code.** NextAuth takes one cookie configuration, and the app reads the session in many places:

- `src/lib/auth.ts`: turn `authOptions` into a function of the request host, so the cookie name and domain depend on the host. `src/app/api/auth/[...nextauth]/route.ts` builds the handler per request.
- Add one helper, for example `getAuthToken(req)`, that calls `getToken` with the right cookie name for the host. Replace the **61 direct `getToken(...)` calls in 47 files** with it. This is a mechanical find-and-replace, but it touches almost every API route, so it needs the full regression pass in section 5.
- The 6 `getServerSession(authOptions)` calls take the host-aware options.
- `src/app/api/patient/switch-family-member/route.ts` (lines 82 to 96) writes the session cookie by hand. It must use the same name and domain.
- New env var `AUTH_COOKIE_DOMAIN` (`.theaspireclinic.com` in production). When it is unset, everything uses the default single cookie, as today.

**Two things to know.**

- The patient cookie is also sent to `www.theaspireclinic.com`, which is HubSpot. This is accepted. What it means in practice:
  - The cookie is encrypted, `HttpOnly` and `Secure`. HubSpot's page scripts (tracking, forms, chat) cannot read it, and nobody can read the patient's id, name or email from it without `NEXTAUTH_SECRET`.
  - HubSpot's servers do receive it in the request headers. If it were ever logged and leaked there, someone could replay it on `patient.` and act as that patient until it expires. Sessions last 30 days and cannot be revoked one by one, so consider shortening the patient session (`maxAge` in `src/lib/auth.ts`) to limit that window.
  - Any page on any `theaspireclinic.com` subdomain can set a cookie for the whole domain. A malicious script on the marketing site could overwrite the patient cookie, which would log a patient out or into the wrong account. That is true of any site with subdomains, shared cookie or not; it is a reason to be careful about third-party scripts added in HubSpot.
  - Mention the shared cookie in the clinic's data protection records, since a patient login token passes through a third party.
- Every user is logged out once at cutover, because the new hosts have no cookie yet.

### 2.4 `api.` for outside systems, `book.` for the chooser and QR codes

**Browser API calls do not change.** Every panel keeps calling `/api/*` on its own host, same origin, so there is no CORS or cross-site cookie work.

**Outside systems get `api.theaspireclinic.com`.** Stripe and Dentally currently call the Vercel URL. Since no link should contain `vercel.app`, and the app will move to EC2, webhooks need a stable name that you own:

- In Stripe, edit the URL of the existing webhook endpoint to `https://api.theaspireclinic.com/api/webhooks/…`. Editing the URL keeps the signing secret; creating a new endpoint would issue a new one. The Stripe account is shared with other apps, so change only this app's endpoint.
- Change the Dentally webhook URL the same way.
- Point `API_BASE_URL` (server-to-self calls) at it.

No path rewriting happens on `api.`; it is the same app answering `/api/*`.

**`book.theaspireclinic.com` serves the chooser at `/` and the QR redirects at `/go/*`.** `NEXT_PUBLIC_APP_URL` becomes `https://book.theaspireclinic.com`, so QR codes encode `book.theaspireclinic.com/go/<slug>`.

This must happen **before any QR code is printed**. A printed code points at its host forever. No codes exist yet (the feature is only on the `feature/qr-code` branch), so there is nothing to migrate.

### 2.5 One helper builds every absolute link

Add a helper (`panelUrl(panel, path)`) that returns `https://patient.theaspireclinic.com/x` when hosts are configured and `<APP_URL>/patient/x` when they are not. Every email link and Stripe return URL goes through it. This replaces the ad hoc use of the four base URL vars for user-facing links.

### 2.6 Wellness on its own subdomain

The wellness booking flow is not a separate folder. It lives inside the patient panel at `/patient/plan-selection/*`, it sends the visitor to `/patient/login` part-way through, and after payment Stripe returns to `/patient/appointments/upcoming?session_id=…`, where the patient dashboard confirms the payment. So the wellness host needs its own mapping, not a simple prefix:

| URL on `wellness.theaspireclinic.com` | Internal path |
|---|---|
| `/` | redirect to `/wellness-treatments` |
| `/wellness-treatments`, `/wellness-treatments/[id]/slots`, `/plans`, `/slot-selection`, `/appointment-booked` | `/patient/plan-selection/…` |
| `/login`, `/otp-verify`, `/register` | `/patient/login`, `/patient/otp-verify`, `/patient/register` |
| anything else under the patient panel | redirect to `patient.theaspireclinic.com` |

On the patient host, `/plan-selection/*` redirects to the wellness host.

The existing `/wellness` page (`src/app/wellness/`) is an old second copy of the "dental or wellness" chooser. It is being removed; `src/app/page.tsx` is the one chooser going forward.

**Login.** Patient and wellness share one session (2.3), so the existing flow keeps working across the two hosts:

- A patient logged in on the dashboard who clicks a wellness link arrives on `wellness.` already logged in.
- A visitor who logs in part-way through booking on `wellness.` is also logged in on `patient.`.
- After payment, Stripe returns to `patient.theaspireclinic.com/appointments/upcoming?session_id=…` as it does today, and the dashboard shows the payment result. The "appointment booked" page does not need to change.

One detail: a logged-in patient who opens `/login` on the wellness host is redirected to the fallback `/patient` today. On the wellness host that fallback should be the wellness home.

The access-password cookie (`plan_access`) is host-only and `/access` is a shared path, so the gate works on the wellness host without changes.

### 2.7 The Vercel URL redirects to the new hosts

Once the subdomains are live, the production `vercel.app` host redirects everything a person might open:

| Request on the `vercel.app` host | Behaviour |
|---|---|
| `/patient/plan-selection/*` | Redirect to `wellness.theaspireclinic.com/*` |
| `/patient/*` | Redirect to `patient.theaspireclinic.com/*` |
| `/dentist/*` | Redirect to `dentist.theaspireclinic.com/*` |
| `/clinic/*`, `/admin` | Redirect to `admin.theaspireclinic.com/*` |
| `/` | Redirect to `book.theaspireclinic.com` |
| `/wellness` | Redirect to `book.theaspireclinic.com` (the page is removed) |
| `/api/*`, `/go/*` | Still answered, as a safety net in case an outside system was missed. Nothing should be configured to use them |

The redirect applies only when the host vars are set and the request host is not one of the configured hosts and not a preview URL. Simplest rule: add `LEGACY_HOST` with the production `vercel.app` hostname and redirect only on an exact match. Query strings are kept, so old email links with ids still open the right page after login.

Use temporary (307) redirects for the first weeks. Browsers cache permanent redirects, which would make a rollback unreliable.

### 2.8 Ready for EC2

Nothing in the design depends on Vercel. The middleware reads the request host, which any server provides. When the app moves:

- **DNS:** the six CNAMEs change from Vercel to the EC2 load balancer or server. No link, QR code or webhook URL changes, because none contains `vercel.app`.
- **SSL:** Vercel issues certificates automatically; on EC2 you need them for all six hosts (an ACM certificate on a load balancer, or certbot on the server). A wildcard certificate for `*.theaspireclinic.com` is possible there.
- **Proxy:** nginx or the load balancer must pass the original `Host` (or `X-Forwarded-Host`) and `X-Forwarded-Proto` headers through.
- **NextAuth:** set `AUTH_TRUST_HOST=true`. On Vercel this is implied; on EC2 it is not. Secure-cookie detection also keys off Vercel today, which is one more reason the helper in 2.3 sets the cookie name explicitly.
- **QR country stats:** `src/lib/qr/tracking.ts` reads `x-vercel-ip-country` (or Cloudflare's header). On EC2 that header is absent unless CloudFront or Cloudflare sits in front; country will be blank otherwise.
- **Old Vercel URL:** once nothing points at it, the Vercel project can be removed. Old emails that contain the Vercel URL stop working at that point.
- `output: "standalone"` is already set in `next.config.mjs`, which is the right build mode for EC2.

---

## 3. Where the code changes

### New files

| File | Purpose |
|---|---|
| `src/lib/panels.ts` | Panel config (prefix, host env var, landing path, public paths), plus pure functions: host to panel, internal path, external path, `panelUrl()`. Must be edge-safe (no Node APIs, no Prisma) because the middleware imports it |
| `src/hooks/usePanelPathname.ts` | Returns the internal (prefixed) path on any host, for components that compare paths |

### Phase 1: routing (required)

| File | Change |
|---|---|
| `src/middleware.ts` | Merge in the logic from 2.2, the wellness mapping from 2.6 and the Vercel-URL redirects from 2.7. On the `book.` host serve only `/` and the shared paths. The role rules stay; only the entry, the redirect targets and the final return change. Read the host from `x-forwarded-host`, falling back to `host`. Read the session through the new `getAuthToken` helper |
| `src/lib/auth.ts`, `src/app/api/auth/[...nextauth]/route.ts` | Host-aware auth options and cookie (2.3) |
| New `src/lib/authToken.ts` (name is a suggestion) | `getAuthToken(req)` helper; edge-safe, because the middleware uses it |
| 47 files with `getToken(...)`, 6 with `getServerSession(...)` | Switch to the helper / host-aware options (2.3) |
| `src/app/api/patient/switch-family-member/route.ts` (82 to 96) | Use the shared cookie name and domain |
| `src/app/(dashboards)/components/SideBar.tsx` (lines 18 to 51) | Use `usePanelPathname()` so the active menu item still highlights |
| `src/app/(dashboards)/patient/plan-selection/components/WellnessTopActions.tsx` (lines 14, 26) | Same hook |
| `.env.example` | Document the new vars (section 4) |

The existing redirects in `next.config.mjs` stay as they are; they still serve preview URLs. The only addition there is the `/wellness` redirect in the chooser section below.

### Phase 2: absolute links (required before go-live)

Without these, Stripe returns and email links land on the `book.` host or the Vercel URL instead of the right panel.

| File | Today | Change to |
|---|---|---|
| `src/app/api/checkout/route.ts` (143, 195 to 197) | `NEXT_PUBLIC_APP_URL` or `origin` + `/patient/appointments/upcoming?session_id=…` | Success: `panelUrl("patient", "/appointments/upcoming?session_id=…")`. Cancel: `panelUrl("wellness", "/wellness-treatments")`. This matters more now, because `NEXT_PUBLIC_APP_URL` becomes the `book.` host |
| `src/app/api/sessions/route.ts` (300, 340 to 342) | same | same |
| `src/app/api/stripe/membership/checkout/route.ts` (89, 111 to 112) | `…/patient/plan-selection/plans` | `panelUrl("wellness", "/plans…")` |
| `src/app/api/stripe/product/checkout/route.ts` (138 to 139) | `process.env.URL` + `/patient/store` | `panelUrl("patient", "/store…")` |
| `src/constants/wellnessEmails/layout.ts` (76) | `NEXT_PUBLIC_APP_URL` + `/patient/plan-selection/...` | `panelUrl("wellness", ...)` |
| `src/app/(dashboards)/patient/(protected)/appointments/upcoming/component/UpcomingAppointmentsContent.tsx`, `src/app/(dashboards)/components/custom-components/TreatmentCard.tsx` | Links from the dashboard into `/patient/plan-selection/…` | Cross-host links to the wellness host via `panelUrl` |
| Login links inside `plan-selection` (`plans.tsx` 237, `SlotSelection.tsx` 327, `TreatmentSlots.tsx` 148, `WellnessTopActions.tsx` 21) | `/patient/login?redirectTo=/patient/plan-selection/…` | No edit required: the middleware maps them on the wellness host. Confirm in testing that `redirectTo` returns to the wellness URL |
| `src/constants/referralEmailTemplates.ts` (861) | `NEXT_PUBLIC_API_BASE_URL` | `panelUrl("dentist" or "admin", ...)` depending on recipient |
| `src/utils/referalEmailDentsit.ts` (19) | same | same |
| `src/notifications/referralNotifications.ts` (172) | same, falls back to `http://localhost:3000/` | `panelUrl("admin", ...)` |
| `src/notifications/reportNotifications.ts` (74) | same | `panelUrl("dentist", ...)` |
| `src/components/ReferralForm.tsx` (339 to 356) and `src/constants/EmailTemplates.ts` (124, 213, 258) | The form passes `NEXT_PUBLIC_API_BASE_URL` as `baseUrl`; templates build `${baseUrl}patient/login`, `${baseUrl}dentist/login`, `${baseUrl}dentist/register` | Pass panel URLs instead. Note this template expects a trailing slash on the base, unlike the others |
| `src/constants/referralEmailTemplates.ts` (908, 984, 1047) and `src/utils/referalEmailDentsit.ts` (39, 56) | `${rawBase}/dentist/register`, `${rawBase}/patient/register` | `panelUrl("dentist", "/register")`, `panelUrl("patient", "/register")` |
| `src/lib/planAccess.ts` (`safeNextPath` default) and the `/access?next=` value set in `src/middleware.ts` (line 35) | `/patient/plan-selection/wellness-treatments` | Works through the redirect rules; switch to the clean wellness path when touching the file |
| `src/app/(dashboards)/patient/plan-selection/appointment-booked/page.tsx` (149) | "View Appointments" links to `/patient/appointments/upcoming` | Cross-host link to the patient host via `panelUrl`. The patient is already logged in there (shared login) |
| `src/app/(dashboards)/clinic/(protected)/(plans-subscriptions)/components/Card.tsx` (74) | `href="/patient/plans"` inside the admin panel | Cross-panel link; use `panelUrl` |
| `src/app/(dashboards)/dentist/(protected)/referral-request/[id]/components/AppointmentCard.tsx` (53) | `router.replace("/clinic/referrals…")` inside the dentist panel | Check whether this is intended; if the component is shared with admin, branch on panel |

`src/lib/qr/generate.ts` needs no code change. It reads `NEXT_PUBLIC_APP_URL`, which becomes `https://book.theaspireclinic.com` (2.4). Set that value before the first QR code is printed and never change it afterwards.

### Phase 3: clean up prefixed links (optional)

Links like `href="/patient/store"` keep working after Phase 1, at the cost of one redirect per click. To remove that hop, change them to clean paths through a small `panelHref()` helper, starting with the highest-traffic places: the sidebar config, the login and OTP forms, and the `plan-selection` flow. This can be done gradually, panel by panel.

### Chooser page

| File | Change |
|---|---|
| `src/app/wellness/` (`page.tsx`, `component/wellness.tsx`) | Delete. Nothing imports it, but `src/components/Menu.tsx` (line 42) has a menu entry with path `/wellness`; update or remove that entry |
| `next.config.mjs` | Add a redirect from `/wellness` to `/`, next to the existing `/landing` one, so old links do not 404 |
| `src/app/page.tsx` (line 3, `WELLNESS_BOOKING_HREF`) | Point the wellness button at the wellness host via `panelUrl("wellness", "/wellness-treatments")`. The page is served at `book.theaspireclinic.com/` |

### Side fix

Add a `/403` page, or change the dentist "not allowed" redirect to a page that exists.

---

## 4. Environment variables

| Variable | Local (`.env.local`) | Vercel Preview (staging branch) | Vercel Production |
|---|---|---|---|
| `NEXT_PUBLIC_PATIENT_HOST` | `patient.aspire.test:3000` | `patient-staging.theaspireclinic.com` | `patient.theaspireclinic.com` |
| `NEXT_PUBLIC_WELLNESS_HOST` | `wellness.aspire.test:3000` | `wellness-staging.theaspireclinic.com` | `wellness.theaspireclinic.com` |
| `NEXT_PUBLIC_DENTIST_HOST` | `dentist.aspire.test:3000` | `dentist-staging.theaspireclinic.com` | `dentist.theaspireclinic.com` |
| `NEXT_PUBLIC_ADMIN_HOST` | `admin.aspire.test:3000` | `admin-staging.theaspireclinic.com` | `admin.theaspireclinic.com` |
| `NEXT_PUBLIC_BOOK_HOST` | `book.aspire.test:3000` | `book-staging.theaspireclinic.com` | `book.theaspireclinic.com` |
| `AUTH_COOKIE_DOMAIN` | `.aspire.test` | `.theaspireclinic.com` | `.theaspireclinic.com` |
| `LEGACY_HOST` | not set | not set | the production `vercel.app` hostname |
| `AUTH_TRUST_HOST` | `true` | not needed on Vercel | not needed on Vercel; `true` on EC2 |
| `NEXT_PUBLIC_APP_URL` | `http://book.aspire.test:3000` | staging book URL | `https://book.theaspireclinic.com` |
| `API_BASE_URL` | `http://localhost:3000` | staging URL | `https://api.theaspireclinic.com` |
| `NEXT_PUBLIC_API_BASE_URL`, `URL` | no longer used for links once Phase 2 is done; remove them after checking nothing else reads them | | |
| `QR_ALLOWED_DOMAINS` | | add the new hosts if QR destinations will point at them | same |

Notes:

- `NEXT_PUBLIC_*` values are baked in at build time. Changing them needs a redeploy.
- Staging and production share `Domain=.theaspireclinic.com` for the patient cookie. Give the staging patient cookie a different name (for example by environment), or a staging login will overwrite a production login in the same browser.
- `AUTH_TRUST_HOST=true` makes NextAuth use the request host, so sign-out returns to the host you were on. The installed NextAuth (4.24.15) supports it.

---

## 5. Testing locally

**Warning: `.env` points at the production database.** Local tests use real accounts and real data. Log in with a test account, do not complete real payments, and do not trigger emails to real patients or dentists.

### Setup

1. Add these names to `/etc/hosts`, all pointing at `127.0.0.1`: `patient.aspire.test`, `wellness.aspire.test`, `dentist.aspire.test`, `admin.aspire.test`, `book.aspire.test`. Plain `*.localhost` names are not used, because browsers do not reliably share a cookie across `localhost` subdomains, and the shared patient login needs that.
1. Put the local values from section 4 in `.env.local`.
2. Run `npm run dev`.
3. Open `http://patient.aspire.test:3000`.

### Quick checks without a browser

Send a request with a fake `Host` header and read the status and `Location`:

- Host `patient.aspire.test:3000`, path `/appointments/upcoming`, logged out: expect a redirect to `/login?redirectTo=/appointments/upcoming`.
- Host `patient.aspire.test:3000`, path `/patient/store`: expect a redirect to `/store`.
- Host `dentist.aspire.test:3000`, path `/`: expect a redirect to `/appointments/upcoming`.
- Host `wellness.aspire.test:3000`, path `/`: expect a redirect to `/wellness-treatments`.
- Host `patient.aspire.test:3000`, path `/plan-selection/plans`: expect a redirect to `wellness.aspire.test:3000/plans`.
- Host `book.aspire.test:3000`, path `/`: expect 200 (the chooser). Path `/patient/login`: expect a redirect to `patient.aspire.test:3000/login`.
- Host `localhost:3000`, path `/patient/login`: expect 200, as today (not a configured host, and `LEGACY_HOST` is unset locally). To test the Vercel-URL redirects, set `LEGACY_HOST=localhost:3000` temporarily.

### Browser test matrix

| # | Test | Expected |
|---|---|---|
| 1 | With `LEGACY_HOST=localhost:3000`: open `/patient/store`, `/dentist/profile`, `/clinic/referrals/123/unassigned?x=1`, `/` | Each redirects to the matching subdomain with the path and query kept; `/` goes to the book host |
| 1a | `book.aspire.test:3000/` | Chooser page; the wellness button opens the wellness host |
| 2 | `patient.aspire.test:3000/` logged out | Lands on `/login`, URL has no `/patient` |
| 3 | Patient login with OTP, with and without `redirectTo` | Ends on the dashboard or the `redirectTo` page, clean URL |
| 4 | Click every sidebar item on each panel | Page loads, URL is clean, active item is highlighted |
| 5 | Refresh and use back/forward on a deep page | Same page, no 404 |
| 6 | Logged in as patient, open `dentist.aspire.test:3000` and `admin.aspire.test:3000` | Login pages (separate sessions). In dev tools, the dentist and admin hosts do not use the patient cookie |
| 6a | Log in as dentist, then open the admin host | Admin login page; the dentist cookie is host-only |
| 7 | Logged in as admin on `admin.` and patient on `patient.` in one browser | Both sessions stay alive |
| 8 | `patient.aspire.test:3000/clinic/referrals` | Redirects to `admin.aspire.test:3000/referrals` |
| 9 | Referring dentist opens `/appointments/upcoming` | Redirected to `/referral-history` (existing role rule still works) |
| 10 | Images, logo, videos, fonts on each panel | Load (no rewrite of `/assets`, `/videos`) |
| 11 | Network tab: API calls | Go to the same host under `/api/...`, return 200, cookie sent |
| 12 | Wellness flow: `wellness.aspire.test:3000/` logged out | Lands on `/wellness-treatments`. Access gate (`/access`) appears if enabled, then returns to the flow |
| 12a | Pick a slot while logged out | Goes to `wellness.aspire.test:3000/login`, and after OTP returns to the same slot on the wellness host |
| 12b | Logged in on `patient.`, click a wellness booking link in the dashboard | Opens the wellness host already logged in; no second OTP |
| 12c | Log in during booking on `wellness.`, then open `patient.` | Dashboard opens without a login |
| 12d | Switch family member on the dashboard, then open `wellness.` | The wellness host shows the switched family member |
| 12e | Sign out on `patient.`, then reload `wellness.` | Logged out on both |
| 13 | Wellness booking up to the Stripe redirect | `success_url` is on the patient host and `cancel_url` on the wellness host; neither is the book host or a Vercel URL (read them from the API response; do not pay) |
| 13a | Regression for the cookie change: on each panel, open every main page and do one create, one edit and one delete | No 401 responses in the network tab. This covers the 47 files that read the session |
| 14 | `book.aspire.test:3000/go/<slug>`; create a QR code in the admin panel | Redirects to the destination; the new code encodes the book host |
| 15 | Sign out on each panel | Returns to that panel's login on the same host |
| 16 | Remove the host vars and `AUTH_COOKIE_DOMAIN`, restart | App behaves exactly as before the change, on every host |

---

## 6. Staging on Vercel (real DNS, SSL, cookies)

Local testing cannot prove secure cookies, SSL or DNS. Test those before touching production.

1. Push the work to a branch.
2. In Vercel, **Settings → Domains**, add `patient-staging`, `wellness-staging`, `dentist-staging`, `admin-staging` and `book-staging` under `theaspireclinic.com` and assign each to that git branch (Preview), not to Production.
3. In IONOS, add a CNAME for each, using the exact value Vercel shows. Do not change nameservers and do not touch `@` or `www` (HubSpot).
4. Set the Preview values from section 4 in Vercel and redeploy the branch.
5. Run the test matrix from section 5 on the staging hosts. Also check the cookies in dev tools: the patient cookie is `Secure`, `HttpOnly` and scoped to `.theaspireclinic.com`; the dentist and admin cookies are scoped to their single host.

Check which database the Preview environment uses before testing payments or emails.

---

## 7. Production rollout

1. **Merge the code with the new vars unset.** Nothing changes for users. This proves the middleware and session-helper changes are safe in today's mode.
2. **Add the six production subdomains in Vercel** (assigned to Production) **and the CNAMEs in IONOS**: `patient`, `wellness`, `dentist`, `admin`, `book`, `api`. Wait for Vercel to show them as valid with SSL. At this point they all serve the app as today.
3. **Move the outside systems to `api.`** while both hosts answer: edit the Stripe webhook endpoint URL and the Dentally webhook URL, and confirm events arrive.
4. **Set the Production env vars from section 4 and redeploy.** Subdomain mode is live, the patient cookie is shared with wellness, and the Vercel URL starts redirecting.
5. **Smoke test** rows 1a, 2, 3, 4, 6, 10, 11, 12b, 13, 14 and 15 of the matrix on production.
6. **Check the rest:**
   - Trigger one referral email and one wellness email to a test address; the links use the new hosts.
   - Open an old email link with the Vercel URL; it redirects to the right subdomain and page.
   - Update the links on the HubSpot site: patient login, dentist login, wellness booking, and the chooser (`book.`).
   - Search the Vercel env vars and the Stripe and Dentally settings for `vercel.app`; only `LEGACY_HOST` should contain it.
7. **Only now print QR codes.**
8. **After a few stable weeks,** consider switching the Vercel-URL redirects from temporary to permanent.

### Rollback

Remove the host vars, `AUTH_COOKIE_DOMAIN` and `LEGACY_HOST`, set `NEXT_PUBLIC_APP_URL` and `API_BASE_URL` back, and redeploy. The app returns to path mode with the single default cookie. Users are logged out once more. The webhook URLs on `api.` keep working, because that host still serves `/api/*`. QR codes printed after step 7 keep working only while `book.` points at the app, so do not remove that DNS record.

---

## 8. Risks and things to watch

| Risk | Mitigation |
|---|---|
| Everyone is logged out once at cutover | Expected. Pick a quiet time; tell clinic staff |
| Old email links contain the Vercel URL | It redirects them to the subdomain with path and query kept (2.7). They stop working when the Vercel project is removed after the EC2 move |
| The session-cookie change touches 47 files; a missed `getToken` call returns 401 for patients only | After the replace, search for any remaining direct `getToken(` call. Matrix row 13a. Consider a lint rule banning direct imports of `getToken` |
| The patient cookie is sent to the HubSpot site | Encrypted, `HttpOnly`, `Secure`. Accepted trade-off of the shared login (2.3) |
| Staging and production patient cookies collide | Different cookie name per environment (section 4) |
| Webhook URL change breaks Stripe or Dentally events | Edit the existing endpoint URL, do not create a new one; do it while both hosts answer (rollout step 3). Stripe is the shared Aspire Wellness account: touch only this app's endpoint |
| A QR code is printed with the wrong host | Print only after rollout step 7 |
| The Vercel-URL redirect catches something it should not | It fires only on an exact `LEGACY_HOST` match, never on preview URLs, and excludes `/api/*` and `/go/*`. Matrix row 1 |
| A hardcoded prefixed link is missed | It still works through the canonical redirect (2.2), so it costs a hop, not a 404 |
| A component compares `usePathname()` to a prefixed path and silently stops matching | Known cases are `SideBar.tsx` and `WellnessTopActions.tsx`. Search for `usePathname` again before merging |
| Stripe returns the user to a host where they are not logged in | Phase 2 must ship together with Phase 1 |
| `NEXT_PUBLIC_APP_URL` is changed after QR codes are printed | Breaks every printed code. Set it to the `book.` host once and add a comment in `.env.example` |
| Client-side navigation through the canonical redirect behaves oddly (prefetch, RSC) | Covered by matrix row 4. If it does, do Phase 3 for the sidebar before go-live |
| Vercel plan | Subdomains are free, but Vercel's Hobby plan is for non-commercial use. A clinic app should be on Pro |

---

## 9. Checks outside the code

These cannot be verified from the repository. Do them before the matching step.

| Check | Where | Why |
|---|---|---|
| Existing records for `patient`, `wellness`, `dentist`, `admin`, `book`, `api`, and any wildcard `*` record | IONOS DNS | An existing A, AAAA or wildcard record conflicts with the new CNAMEs |
| CAA records on `theaspireclinic.com` | IONOS DNS | If CAA records exist and do not allow Let's Encrypt, Vercel cannot issue SSL for the subdomains |
| Which host is in `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_BASE_URL`, `API_BASE_URL`, `URL` for Production | Vercel env vars | That is the hostname for `LEGACY_HOST`. Any other place it appears must move to a new host |
| Stripe webhook endpoint URL and Dentally webhook URL | Stripe dashboard, Dentally | Note the current URLs before changing them to `api.` (rollout step 3) |
| Any other place the Vercel URL is written down: email signatures, printed material, HubSpot pages, Dentally settings | Clinic, HubSpot | Each one needs updating to a new host |
| Whether `NEXTAUTH_URL` is set | Vercel env vars | Harmless on Vercel (the request host wins), but note its value |
| Which database and Stripe keys the Preview environment uses | Vercel env vars | Staging tests in section 6 hit whatever Preview points at |
| Vercel plan | Vercel billing | Commercial use needs Pro |
| Links to the panels on the marketing site | HubSpot | Update after cutover: patient login, dentist login, wellness booking, and the chooser |

---

## 10. Decisions

### Settled

- **Domain:** `theaspireclinic.com`. `www` and the apex stay on HubSpot.
- **Admin panel:** `admin.theaspireclinic.com`.
- **Wellness:** its own subdomain, `wellness.theaspireclinic.com`.
- **Login:** patient and wellness share one login; dentist and admin each have their own (2.3).
- **Chooser:** `src/app/page.tsx` at `book.theaspireclinic.com`; the old `/wellness` copy is deleted.
- **No Vercel URL in any link.** The Vercel URL only redirects (2.7). The app moves to EC2 later (2.8).

- **QR codes:** none printed or shared; the feature is not on `main`. They will be created on `book.` from the start.
- **Webhooks and backend:** `api.theaspireclinic.com`.
- **Patient cookie reaching HubSpot:** accepted, with the notes in 2.3.

Nothing is open. The remaining work before implementation is the list of outside checks in section 9.

### To revisit later

**The patient cookie reaching HubSpot.** Accepted for launch; to be reviewed afterwards. The shared patient and wellness login uses a cookie on `.theaspireclinic.com`, so the browser also sends it to the HubSpot site on `www`. Nothing breaks on either site. The points to review:

- **HubSpot's page scripts cannot read it.** The cookie is encrypted and hidden from JavaScript, so tracking, forms and chat scripts never see it, and the patient's id, name and email cannot be read from it without `NEXTAUTH_SECRET`.
- **HubSpot's servers do receive it.** If it were ever logged and leaked on their side, someone could replay it on the patient subdomain and act as that patient until it expires. Sessions last 30 days and cannot be cancelled one by one. Shortening the patient session (`maxAge` in `src/lib/auth.ts`) would limit that window.
- **A script on the marketing site could overwrite it.** Any subdomain can set a cookie for the whole domain, so a malicious third-party script added in HubSpot could log a patient out or into the wrong account. This is true for any site with subdomains, shared cookie or not.
- **Data protection paperwork.** A patient login token passes through a third party, so it is worth a line in the clinic's data protection records.

Options when this is revisited: shorten the patient session; or replace the shared cookie with a one-time hand-off token between `patient.` and `wellness.`, which keeps the cookie off HubSpot but is new security-sensitive code and does not carry family-member switching across.
