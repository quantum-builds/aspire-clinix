# QR Code Manager (Admin Dashboard): Implementation Plan

> The user runs all commands (npm install, Prisma migrate, build, git).

---

## 1. Context & Goal
Aspire needs QR codes for outdoor use: hoardings, the clinic front and print. Aspire must own and control them.

- Each QR code points to a **fixed Aspire URL**: `https://<aspire-domain>/go/{slug}`.
- That URL **302-redirects** to a destination that an admin can change at any time, so the printed QR code never changes.
- The QR image is a **PNG only**, generated on the server and stored in **our S3 bucket**.
- Scans are tracked in our own database and through UTM tags for website analytics.

Benefits:
- No third-party QR subscription.
- No reprinting when a campaign changes.
- Full ownership of the images, the redirects and the data.
- Visit tracking.
- A recognisable, trustworthy address.

---

## 2. Key Decisions
| Topic | Decision |
|---|---|
| URL | `/go/{slug}`. The admin chooses the slug, and it is **immutable after creation** because it is printed. |
| Format | **PNG only**: 2048×2048 px, error correction **H** (30%, survives dirt, glare and damage), 4-module white quiet zone, pure black on white. 2048 px prints cleanly up to about 60–70 cm. |
| Redirect | **302 + `Cache-Control: no-store`**. Never 301, because browsers cache it and later destination changes would stop working. |
| Storage | S3 key `uploads/aspire-clinic/qr-codes/{qrId}.png`. Bucket stays **private**. Images are shown and downloaded through short-lived presigned GET URLs. |
| Tracking | A `QrScan` row per scan (device, OS, country, hashed IP), a denormalised counter, and UTM params added to the destination. |
| Delete | **Soft delete / archive only.** A deleted code may still be printed somewhere, so it keeps redirecting to the fallback (homepage) and its slug is never reused. |

---

## 3. Limits
All limits live in one constants file, `src/constants/qrCode.ts`, so they are easy to tune.

| Limit | Value | Enforced in |
|---|---|---|
| Max QR codes (non-archived) | **100** | POST API (count check) |
| Name length | 3–100 chars | zod |
| Slug | `^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$` (3–50 chars, lowercase, digits, single hyphens, no leading or trailing hyphen) | zod + DB `@unique` |
| Reserved slugs | `admin, api, go, clinic, patient, dentist, login, static, test, null, undefined` | zod |
| Destination URL length | ≤ 2048 chars | zod |
| UTM fields | ≤ 100 chars each, `[a-zA-Z0-9_-]` | zod |
| PNG size | Fixed 2048 px (not user-controlled), roughly 30–60 KB | Server |
| Admin create / update / regenerate | **30 requests / hour / admin** | In-memory rate limiter |
| Public `/go/{slug}` | **60 requests / minute / IP**. Over the limit, the visitor **still gets redirected but the scan is not logged**, so a real visitor is never blocked while the stats are protected. | In-memory rate limiter |
| Duplicate scan window | The same `ipHash` + QR within **30 min** counts as a scan but is flagged `isRepeat=true`. Unique counts ignore repeats. | `/go` handler |
| Presigned URL expiry | Preview **5 min**, download **2 min** | S3 helper |
| Scan data retention | Raw `QrScan` rows are kept for **24 months**. Older rows are removed by a cleanup step documented for a later cron. Totals remain on `QrCode`. | Doc / later cron |
| Stats range | `7d`, `30d`, `90d` or `12m` only (enum) | zod |
| List page size | 20 (max 50) | API pagination |

**Rate limiter:** the in-memory limiter in `src/app/api/access/route.ts` (`isLimited`) becomes a reusable `src/lib/rateLimit.ts` with `createRateLimiter({ limit, windowMs })`. The note there still applies: on Vercel or other serverless hosting, swap in Upstash Ratelimit later without changing call sites.

---

## 4. Security

### 4.1 Access control
- Every `/api/qr-codes/*` route checks `getToken` and returns **401** with no token and **403** if `role !== TokenRoles.ADMIN`, the same pattern as `src/app/api/treatments/route.ts`.
- API routes are **not** covered by the middleware matcher, so the check must be inside **each** handler. A shared `requireAdmin(req)` helper in `src/lib/qr/auth.ts` avoids forgetting it.
- Admin pages under `/clinic/(protected)/qr-codes` are already protected by `src/middleware.ts`, which requires the ADMIN role.
- `/go/[slug]` is intentionally **public**. It only redirects and never exposes data.

### 4.2 Open-redirect & malicious-destination protection
Destination validation lives in `src/lib/qr/validateDestination.ts` and runs on both create and update.

- **Allowed:**
  - Site-relative paths starting with `/`. `//` (protocol-relative) and `/\` are rejected.
  - Absolute **`https://`** URLs only.
- **Rejected:**
  - Other schemes: `http:`, `javascript:`, `data:`, `vbscript:`, `file:` and others.
  - URLs with credentials (`user:pass@`).
  - IP-literal hosts, `localhost` and internal hosts.
  - Control characters or whitespace.
- **Domain allow-list:** `QR_ALLOWED_DOMAINS` env var, e.g. `aspireclinic.co.uk,www.aspireclinic.co.uk,instagram.com`. External domains not on the list are rejected.
  - This stops a compromised admin account, or a typo, from turning Aspire's printed hoardings into a phishing redirect.
  - If the env var is empty, **only same-site destinations** are allowed (safe default).
- The URL is parsed with `new URL()` and the **normalised** URL is stored, never the raw string.
- **The `/go` handler validates again at redirect time** (defence in depth, in case a DB row was edited directly).

### 4.3 Input & output safety
- Every API body and query is parsed with **zod** (`src/lib/validations/qrCode.ts`), using `.strict()` so unknown fields are rejected.
- **PATCH rejects `slug`** with a 400 error.
- The slug is looked up through Prisma (parameterised), and the regex is checked **before** the DB query, so bad slugs never reach the DB.
- Names and URLs are rendered as text by React (no `dangerouslySetInnerHTML`).
- Error responses use generic messages and never leak stack traces or S3 keys.

### 4.4 S3 security
- The QR PNG is **generated on the server** with the `qrcode` package and uploaded with `PutObjectCommand` (new `src/lib/s3Upload.ts`).
  - The browser **never uploads** QR files, so no arbitrary file types or sizes can come in.
  - `ContentType: image/png` is fixed, and `ContentDisposition` is set.
- The object key is built from the **DB id** (`qr-codes/{qrId}.png`), never from user input, so there is no path traversal.
- The bucket and objects stay **private** (no public ACL). Access is only through short-lived presigned GET URLs issued by the admin API.
- Downloads use `ResponseContentDisposition: attachment; filename="aspire-qr-{slug}.png"`.
- The AWS IAM key should be restricted to `s3:PutObject` / `s3:GetObject` / `s3:DeleteObject` on `uploads/aspire-clinic/*`. This is a deployment note for whoever manages AWS.

### 4.5 Privacy (GDPR)
- **No raw IP addresses are stored.** `ipHash = sha256(ip + QR_IP_HASH_SECRET)`, using a new env secret.
- The stored user agent is truncated to 512 chars. Only coarse data is kept: device, OS and country (from the `x-vercel-ip-country` / `cf-ipcountry` header, if present).
- No cookies are set on `/go`.

### 4.6 Abuse & bot filtering
- Requests whose user agent matches known bots or link-preview crawlers (`bot|crawler|spider|facebookexternalhit|WhatsApp|Slackbot|TelegramBot|Twitterbot|LinkedInBot|preview`) are **redirected but not logged**.
- HEAD requests are redirected but not logged.
- Scan logging is wrapped in try/catch and done after the redirect is built, so **a logging failure never blocks the redirect**.

### 4.7 Change history (destination versions)
- `QrCode` stores `createdById` and `updatedById`.
- Every destination change creates a new **`QrDestination`** row (see section 5.1). That row records who set the URL, when it started and when it ended.
- This answers "who changed where the hoarding points, and when?" It also replaces a separate audit table.

---

## 5. Database (`prisma/schema.prisma`)
```prisma
enum QrCodeStatus { ACTIVE INACTIVE ARCHIVED }

model QrCode {
  id             String       @id @default(cuid())
  name           String
  slug           String       @unique                // immutable
  status         QrCodeStatus @default(ACTIVE)
  currentDestinationId String? @unique               // points to the live QrDestination
  currentDestination   QrDestination? @relation("CurrentDestination", fields: [currentDestinationId], references: [id])
  pngKey         String                              // S3 key
  scanCount      Int          @default(0)
  uniqueCount    Int          @default(0)
  lastScannedAt  DateTime?
  createdById    String?
  updatedById    String?
  createdAt      DateTime     @default(now())
  updatedAt      DateTime     @updatedAt
  archivedAt     DateTime?
  scans          QrScan[]
  destinations   QrDestination[]
  @@index([status])
}

// One row per URL the QR code has ever pointed to (its destination history).
model QrDestination {
  id             String    @id @default(cuid())
  qrCodeId       String
  qrCode         QrCode    @relation(fields: [qrCodeId], references: [id], onDelete: Cascade)
  currentFor     QrCode?   @relation("CurrentDestination")
  url            String                     // normalised, validated
  label          String?   @db.VarChar(100) // e.g. "Whitening offer - Dec"
  addUtm         Boolean   @default(true)
  utmSource      String    @default("qr")
  utmMedium      String    @default("offline")
  utmCampaign    String?                    // defaults to `${slug}-v${version}`
  version        Int                        // 1, 2, 3 ... per QR code
  activeFrom     DateTime  @default(now())
  activeTo       DateTime?                  // null = currently live
  scanCount      Int       @default(0)      // denormalised per-URL counters
  uniqueCount    Int       @default(0)
  createdById    String?
  createdAt      DateTime  @default(now())
  scans          QrScan[]
  @@unique([qrCodeId, version])
  @@index([qrCodeId, activeFrom])
}

model QrScan {
  id        String   @id @default(cuid())
  qrCodeId  String
  qrCode    QrCode   @relation(fields: [qrCodeId], references: [id], onDelete: Cascade)
  destinationId String                     // which URL this scan was sent to
  destination   QrDestination @relation(fields: [destinationId], references: [id], onDelete: Cascade)
  scannedAt DateTime @default(now())
  isRepeat  Boolean  @default(false)
  device    String?  // mobile | tablet | desktop
  os        String?
  country   String?
  userAgent String?  @db.VarChar(512)
  referrer  String?  @db.VarChar(512)
  ipHash    String?  @db.VarChar(64)
  @@index([qrCodeId, scannedAt])
  @@index([qrCodeId, ipHash, scannedAt])
  @@index([destinationId, scannedAt])
}
```
The user runs `npx prisma migrate dev --name add_qr_codes`.

### 5.1 Why `QrDestination` exists (one QR code, many URLs over time)
Example: an admin keeps **one** QR code on the hoarding and changes its URL **5–10 times**, every 5–10 days.

**How the IDs relate:**
- **`QrDestination.qrCodeId` is the same for every version of one QR code.** It is the foreign key to that single `QrCode` row.
- **`QrDestination.id` is unique per version.** It identifies one URL period.
- `QrScan` stores both: `qrCodeId` (which QR code) and `destinationId` (which URL the scan went to).

| QrDestination.id | qrCodeId | version | url | activeFrom | activeTo |
|---|---|---|---|---|---|
| `dst_1` | `qr_abc` | 1 | /invisalign | 01 Dec | 08 Dec |
| `dst_2` | `qr_abc` | 2 | /whitening-offer | 08 Dec | 15 Dec |
| `dst_3` | `qr_abc` | 3 | /implants-offer | 15 Dec | null (live) |

`QrCode(id = qr_abc).currentDestinationId = dst_3`. `@@unique([qrCodeId, version])` prevents two rows with the same version number for one QR code.

- A URL change **never overwrites** the old one. It closes the current version (`activeTo = now`) and creates a new version (`version + 1`, `activeFrom = now`).
- Each scan is tied to the **exact version** it was redirected to (`QrScan.destinationId`), so scans are never mixed between campaigns.
- Each version gets its own UTM campaign by default (`hoarding-a1-v1`, `-v2`, …). Google Analytics therefore also shows each URL period separately. An admin can type a custom campaign name instead, e.g. `whitening-dec`.

Example result on the detail page (**Destination history** table):

| # | URL / label | Active | Days | Scans | Unique | Scans/day |
|---|---|---|---|---|---|---|
| v3 | /implants-offer | 15 Dec – **now** | 6 | 140 | 118 | 23.3 |
| v2 | /whitening-offer | 08 Dec – 15 Dec | 7 | 210 | 175 | 30.0 |
| v1 | /invisalign | 01 Dec – 08 Dec | 7 | 95 | 80 | 13.6 |

- **Scans/day** makes periods of different lengths comparable. This shows which campaign performed best.
- The QR code's total = sum of all versions. The scans-per-day chart draws a marker line on each change date.
- **Re-using an old URL** (e.g. going back to v1's page) still creates a **new version**, so the two periods stay separate.
- Old versions are **read-only**. History can't be edited or deleted, except by the 24-month scan retention, and the version rows themselves are kept.
- **Limit:** a maximum of **500 versions per QR code** (far beyond 10 changes a month), enforced in `POST /destinations`.

---

## 6. Flows

### 6.1 Create QR code (admin)
```
Admin → /clinic/qr-codes/new → fills Name, Slug (auto-suggested from name), Destination, UTM
  → live preview of "https://<domain>/go/{slug}" + slug-immutable warning
  → POST /api/qr-codes
     1. requireAdmin → 401/403
     2. rate limit (30/h/admin) → 429
     3. zod validate + validateDestination → 400 with field errors
     4. count non-archived < 100 → else 409 "QR limit reached"
     5. slug unique (incl. archived) → else 409 "Slug already used"
     6. pre-generate the id (cuid), generate PNG (qrcode, level H, 2048px, margin 4)
        for `${NEXT_PUBLIC_APP_URL}/go/{slug}` and upload to S3 `uploads/aspire-clinic/qr-codes/{id}.png`
        → S3 failure: 502, nothing written to the DB
     7. prisma.$transaction: create QrCode (with pngKey) → create QrDestination v1 → set currentDestinationId
        → DB failure: the uploaded PNG is deleted again (no orphan files)
  → 201 → toast, invalidate ["qr-codes"], redirect to detail page
```
`NEXT_PUBLIC_APP_URL` **must** be set. If it is missing or is not `https://` in production, the API refuses to generate the code (500 with a clear log). This prevents printing a localhost QR code.

### 6.2 Scan (public visitor)
```
Phone camera → GET /go/{slug}
  1. slug regex check → fail → 302 to "/"
  2. find QrCode by slug, including currentDestination (select only needed fields)
  3. not found / INACTIVE / ARCHIVED / no current destination → 302 to "/" (fallback)
  4. re-validate destination URL → invalid → 302 to "/" + error log
  5. build final URL from the current version: resolve relative paths, append its UTM (never overwrite existing utm_* params)
  6. if not bot, not HEAD, and IP rate limit OK:
       ipHash; repeat = exists scan with the same qr + ipHash within 30 min
       $transaction: create QrScan (destinationId = current version);
                     increment QrCode.scanCount and QrDestination.scanCount
                     (+ both uniqueCount if !repeat); set lastScannedAt
       (try/catch: a logging error is only logged)
  7. return 302 Location: finalUrl, Cache-Control: no-store, Referrer-Policy: strict-origin-when-cross-origin
```

### 6.3 Change destination (campaign change, no reprint)
```
Admin → detail page → "Change destination" (URL, optional label, UTM campaign)
  → POST /api/qr-codes/{id}/destinations
  requireAdmin → rate limit → zod → validateDestination
  → reject if the URL + UTM are identical to the current version (400 "No change")
  → reject if versions ≥ 500 (409)
  → prisma.$transaction:
       current version: activeTo = now
       create QrDestination (version + 1, activeFrom = now, createdById = admin)
       QrCode.currentDestinationId = new id, updatedById = admin
  → takes effect on the very next scan (302 + no-store); old scans stay on the old version
```
Name, status and other QR fields are still changed via `PATCH /api/qr-codes/{id}`. **PATCH cannot change the URL**: URL changes only go through `/destinations`, so history is always kept.

### 6.4 Activate / deactivate
`PATCH { status: ACTIVE | INACTIVE }` updates `updatedById`. While INACTIVE, scans go to the homepage. The destination history is unchanged.

### 6.5 Download PNG
```
Admin → Download → GET /api/qr-codes/{id}/download
  requireAdmin → presigned GET (2 min, attachment "aspire-qr-{slug}.png") → browser downloads
```

### 6.6 Regenerate PNG (only needed if the domain changes)
`POST /api/qr-codes/{id}/regenerate` (rate-limited, sets `updatedById`) overwrites the same S3 key. This is the only time the image changes, and the slug stays the same.

### 6.7 Archive (instead of delete)
`DELETE /api/qr-codes/{id}` sets `status = ARCHIVED`, `archivedAt` and `updatedById`. The destination history and scans are kept.
- The slug stays reserved, scans go to the fallback, and the S3 PNG is kept.
- Archived codes are hidden from the list by default and can be shown with a filter.
- They don't count toward the 100 limit.

### 6.8 Stats
`GET /api/qr-codes/{id}/stats?range=30d&destinationId=` returns:
- Total and unique scans, scans per day, and the device and OS split. Results are aggregated with Prisma `groupBy` / raw `date_trunc`.
- **Per-version breakdown:** for each `QrDestination`, its URL, label, `activeFrom`/`activeTo`, days live, scans, unique and scans/day.
- Change markers (version start dates) for the chart.
- An optional `destinationId` filter limits all stats to one URL period.

---

## 7. API Summary (all admin-only except `/go`)
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/qr-codes?page&status&search` | Paginated list |
| POST | `/api/qr-codes` | Create + generate PNG + upload to S3 |
| GET | `/api/qr-codes/[id]` | Detail + presigned preview URL (5 min) + current destination |
| PATCH | `/api/qr-codes/[id]` | Update name and status (slug and URL forbidden) |
| GET | `/api/qr-codes/[id]/destinations` | Destination history (all versions with their counts) |
| POST | `/api/qr-codes/[id]/destinations` | Change URL: closes the current version and creates a new one |
| DELETE | `/api/qr-codes/[id]` | Archive |
| GET | `/api/qr-codes/[id]/download` | Presigned download (2 min) |
| POST | `/api/qr-codes/[id]/regenerate` | Regenerate PNG |
| GET | `/api/qr-codes/[id]/stats?range=` | Stats |
| GET | `/go/[slug]` | **Public** redirect + scan log |

Responses use `createResponse(status, message, data)` from `src/utils/createResponse.ts`. Status codes: 400 validation, 401, 403, 404, 409 limit or duplicate, 429 rate limit, 502 S3 failure.

---

## 8. Admin UI: `src/app/(dashboards)/clinic/(protected)/qr-codes/`
- **Sidebar:**
  - Add `{ name: "QR Codes", icon: "qr", href: "/clinic/qr-codes" }` to `SIDEBAR_CONTENT` in `clinic/(protected)/layout.tsx`.
  - Add a `"qr"` branch that renders lucide `QrCode` in `src/app/(dashboards)/components/SideBar.tsx`, in both the top-level and sub-page icon branches.
- **`page.tsx` (list):**
  - `PageTopBar` with a "Create QR Code" button, disabled with a tooltip when the limit is reached. A usage counter shows e.g. "12 / 100".
  - Table columns: thumbnail, name, `/go/slug` (copy), destination (truncated), status badge, scans, unique, last scanned, and an actions menu (view, edit, download, activate/deactivate, archive).
  - Search, status filter and pagination.
- **`new/page.tsx`:** `QrCodeForm` with react-hook-form + the shared zod schema.
  - Slug auto-suggest and a live full-URL preview.
  - Red warning: "Slug cannot be changed after creation, because it is printed."
  - Destination help text showing the allowed domains.
- **`[id]/page.tsx` (detail):**
  - Large PNG preview, a **Download PNG** button and a "Test link" button (opens `/go/{slug}`).
  - A **"Change destination"** dialog (URL, label, UTM campaign) and a status toggle.
  - Stat cards (total, unique, last 7 and 30 days), a scans-per-day `recharts` chart (already installed) with a range selector, dotted lines on each URL-change date, and a device split.
  - A **Destination history** table (version, URL/label, active period, days, scans, unique, scans/day, changed by). Clicking a row filters the chart and stats to that period.
  - An outdoor print guide box (section 10).
- **`[id]/edit/page.tsx`:** same form, with the slug disabled.
- Archive uses the existing `ConfirmationModal`. It explains that the code will redirect to the homepage and that the slug can't be reused.
- Loading uses skeletons, and empty states use `NoContent1`, as in the Treatments pages.

---

## 9. Files

**New**
- `src/constants/qrCode.ts`: limits, reserved slugs, bot regex
- `src/lib/rateLimit.ts`: reusable limiter (extracted from `api/access/route.ts`)
- `src/lib/s3Upload.ts`: `uploadBufferToS3`, `getPresignedGetUrl` (uses `src/config/s3-config.ts`)
- `src/lib/qr/generate.ts`: `buildQrTargetUrl`, `generateQrPng`
- `src/lib/qr/validateDestination.ts`
- `src/lib/qr/auth.ts`: `requireAdmin`
- `src/lib/qr/tracking.ts`: user-agent parsing, bot check, IP hash, UTM builder
- `src/lib/validations/qrCode.ts`: zod schemas
- `src/app/go/[slug]/route.ts`
- `src/app/api/qr-codes/route.ts`, `[id]/route.ts`, `[id]/destinations/route.ts`, `[id]/download/route.ts`, `[id]/regenerate/route.ts`, `[id]/stats/route.ts`
- `src/app/(dashboards)/clinic/(protected)/qr-codes/**`: pages and components (`QrCodeDataTable`, `QrCodeForm`, `ChangeDestinationDialog`, `DestinationHistoryTable`, `QrStats`, `QrPrintGuide`)
- `src/services/qrCodes/qrCodeQuery.ts`, `qrCodeMutation.ts`: query keys `["qr-codes"]`, `["qr-code", id]`, `["qr-code-stats", id, range]`

**Modified**
- `prisma/schema.prisma`
- `src/config/api-config.ts`: `ENDPOINTS.qrCodes`
- `src/app/(dashboards)/clinic/(protected)/layout.tsx`, `src/app/(dashboards)/components/SideBar.tsx`
- `src/app/api/access/route.ts`: use the shared `rateLimit.ts` (no behaviour change)
- `.env.example`: `NEXT_PUBLIC_APP_URL` (must be the production https domain), `QR_ALLOWED_DOMAINS`, `QR_IP_HASH_SECRET`

**Dependencies (the user installs):** `npm i qrcode` and `npm i -D @types/qrcode`

---

## 10. Outdoor Print Guide (shown on the detail page)
- Use the downloaded 2048 px PNG. It is good for up to about 60–70 cm printed width. For a larger hoarding, ask the printer to scale with "nearest neighbour" (no smoothing), or use Regenerate later if a larger size is ever needed.
- **Minimum size is about scan distance ÷ 10.** For example, at 3 m the code should be at least 30 cm.
- Keep the white border. Use black on white only: no inverted colours and no logo over the code.
- Add a call to action and the readable URL under the code, e.g. "Scan me · aspireclinic.co.uk/go/clinic-front".
- Use a matte or anti-glare finish outdoors and avoid shiny laminate.
- Test-scan the printed proof with both iPhone and Android before the final print.

---

## 11. Verification
1. The user installs the dependencies, runs the migration, sets the env vars and runs `npm run dev`.
2. **Create:**
   - Create a code. The PNG should exist in S3 at `uploads/aspire-clinic/qr-codes/{id}.png`, and the preview and download should work.
   - The downloaded file should be 2048 px and named `aspire-qr-{slug}.png`.
3. **Scan:**
   - Scan with a phone. It should land on the destination with UTM params, and the scan count should go up by 1.
   - Scan again within 30 min. Total should go up but unique should not.
4. **Change destination (multiple times):**
   - Change the URL 3 times, scanning a few times between each change.
   - The **same** printed PNG should always go to the newest URL.
   - The history table should show v1–v4 with correct start and end dates, and each version's scans should match only the scans made during its period.
   - UTM campaigns should be `slug-v1`, `-v2`, and so on.
   - Re-using an old URL should create a new version. A change to an identical URL should return 400.
   - PATCH with `destinationUrl` should return 400.
5. **Status:**
   - INACTIVE and archived codes should redirect to `/`.
   - An unknown or invalid slug should redirect to `/`.
6. **Security:**
   - These destinations should be rejected: `javascript:alert(1)`, `http://…`, `//evil.com`, `https://evil.com` (not on the allow-list), and `https://user:pass@site`.
   - PATCH with `slug` should return 400.
   - A non-admin token should get 401/403 on every `/api/qr-codes` route.
   - curl with `User-Agent: WhatsApp` should redirect without logging a scan.
7. **Limits:**
   - The 101st create should return 409.
   - A 31st admin create or update within an hour should return 429.
   - More than 60 `/go` hits per minute from one IP should still redirect, but no scans should be logged after the limit.
8. **Failure:** with S3 credentials temporarily broken, create should return 502 and leave no DB row.
