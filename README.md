# Gymlog (`v1.0`)

**Live App:** <https://gymlog-d2sc.onrender.com/>  
**Release Tag:** `v1.0`

**Gymlog** is a responsive, dark-theme gym performance and body measurement tracker backed by **MySQL 8+**, **Node.js**, **Express**, and **React**.

---

## Features

- **Dashboard**: Asymmetric dark-obsidian overview of 7-day training volume, latest body weight & BMI, personal records / estimated 1RM, active reminder banners, and quick weight check-ins.
- **Workout Log**: Log, edit, filter, and delete workouts by date, exercise, sets, reps, load, and notes with automatic volume calculations.
- **Measurement History & Progress Charts**: Track body weight and height over time with interactive SVG progress charts (weight progression and training volume / per-exercise load progression) plus BMI tracking.
- **Metric & Imperial Units**: Per-account unit preference (`metric` for kg / cm, `imperial` for lbs / ft & in). All weights and heights are stored canonically in MySQL and convert dynamically across the entire UI.
- **Smart Reminders & Push Notifications**:
  - Daily body-weight reminder at the user's chosen time & IANA timezone — dispatches an **in-app notification** and a **Web Push notification** if weight has not been logged that day.
  - Monthly height check-in prompt calculated automatically `+1 calendar month` from the user's last height entry.
  - Master **Enable / Disable** toggle plus **Snooze** (`15m`, `1h`, `4h`, `Until Tomorrow`, and `Resume`).
- **Account Settings**: Change unit system, update password (verified against current Argon2id hash and revoking other active sessions), and manage active sessions.

---

## Security & Network Hardening

- **Argon2id Password Hashing**: Passwords are never stored in plaintext. Only PHC-formatted Argon2id hashes (`$argon2id$v=19$m=65536,t=3,p=1$...`) are stored, reinforced by a MySQL `CHECK (password_hash LIKE '$argon2id$%')` constraint.
- **SQL Injection Prevention**: Every database query uses `mysql2/promise` server-side parameterized prepared statements (`pool.execute(sql, params)`).
- **Sessions & CSRF**:
  - Session tokens are 32-byte cryptographically random values stored in `HttpOnly`, `SameSite=Lax` cookies (`Secure` over HTTPS / trusted `X-Forwarded-Proto=https`).
  - Only the SHA-256 digest of each session ID is persisted in the MySQL `sessions` table.
  - State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require a valid `X-CSRF-Token` verified in constant time (`crypto.timingSafeEqual`) plus `Origin` and `Sec-Fetch-Site` validation.
  - Session IDs are rotated on login, registration, and password changes.
- **Authorization (IDOR Protection)**: Every query and mutation scopes records by `WHERE id = ? AND user_id = ?` using the authenticated server-side session user ID.
- **Input Validation & Output Escaping**: All inputs are strictly validated server-side with Zod schemas (`YYYY-MM-DD` calendar validation, IANA timezone verification, numeric bounds, strict unknown-field rejection). Security headers enforce `Content-Security-Policy` (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and React renders text safely without `innerHTML`.
- **Rate Limiting & Trusted Proxy IP Resolution**:
  - `/api/*` endpoints are strictly rate-limited to **10 requests per IP address per minute** (`RATE_LIMIT_MAX=10`, `RATE_LIMIT_WINDOW_MS=60000`).
  - Exceeding the limit returns HTTP `429 Too Many Requests` with `Retry-After`, `X-RateLimit-*` headers, and JSON `{ retryAfterSeconds, retryAt }`.
  - `X-Forwarded-For` is ignored unless the direct TCP socket peer matches `TRUSTED_PROXIES` (supporting IPv4, IPv6, CIDR ranges, and `loopback`). When trusted, `X-Forwarded-For` is walked right-to-left to defeat leftmost header spoofing.
- **Compression & Request Payload Limits**:
  - Responses >= 128 bytes for compressible MIME types (`application/json`, HTML, CSS, JS, SVG) are compressed with **Brotli (`br`)** (preferred) or **gzip**, with `Vary: Accept-Encoding`.
  - Incoming JSON requests support `Content-Encoding: br`, `gzip`, `deflate`, or `identity`, rejecting unsupported/stacked encodings with `415`.
  - Strict streaming size limits protect against decompression bombs: `MAX_COMPRESSED_BODY_BYTES=32768` (32 KB) and `MAX_DECOMPRESSED_BODY_BYTES=131072` (128 KB), returning `413 Payload Too Large` immediately on overflow.

---

## Prerequisites

- **Node.js** `>= 22.0.0` (tested on Node 26)
- **MySQL** `>= 8.0.16` (for `CHECK` constraints, `utf8mb4_unicode_ci`, and descending indexes)

---

## MySQL Setup & Migrations

### 1. Create a MySQL User and Configure `.env`

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

In MySQL (as an admin user), create the application database and least-privilege user:

```sql
CREATE DATABASE IF NOT EXISTS gymlog
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'gymlog_app'@'127.0.0.1'
  IDENTIFIED BY 'change_this_strong_mysql_password';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, INDEX, ALTER, REFERENCES
  ON gymlog.* TO 'gymlog_app'@'127.0.0.1';

FLUSH PRIVILEGES;
```

Update `.env` with matching credentials:

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=gymlog_app
MYSQL_PASSWORD=change_this_strong_mysql_password
MYSQL_DATABASE=gymlog
```

If using a managed cloud MySQL provider with a custom CA certificate (such as **Aiven** `ca.pem`), also set:

```env
MYSQL_SSL=true
MYSQL_CA_CERT=-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----
```

### 2. Run Migrations

Build and run the idempotent migration runner (which creates `schema_migrations`, applies `db/migrations/*.sql`, and verifies SHA-256 checksums):

```bash
npm install
npm run build
npm run migrate
```

For development without building `dist/` first:

```bash
npm run migrate:dev
```

Alternatively, you can inspect or apply the full reference DDL directly from [db/schema.sql](db/schema.sql) or [db/migrations/001_initial_schema.sql](db/migrations/001_initial_schema.sql):

```bash
mysql -u root -p < db/schema.sql
```

### Schema Overview

| Table | Purpose |
| --- | --- |
| `schema_migrations` | Applied migration versions & SHA-256 checksums |
| `users` | Unique `user_id`, canonical handle, Argon2id `password_hash`, `unit_system` |
| `sessions` | SHA-256 hashed session IDs, bound `csrf_token`, IP/UA metadata, expiry |
| `workouts` | Workout logs (`workout_date`, `exercise`, `sets`, `reps`, canonical `weight_kg`, `notes`) |
| `weight_entries` | Body weight history (`recorded_date`, canonical `weight_kg`, `note`) |
| `height_entries` | Body height history (`recorded_date`, canonical `height_cm`, `note`) |
| `reminder_settings` | Master `enabled`, `reminder_time`, `timezone`, snooze timestamps, last notified dates |
| `notifications` | In-app notification inbox & idempotent daily/monthly trigger keys |
| `push_subscriptions` | Browser Web Push endpoints (`endpoint_hash`, `p256dh`, `auth`) |

---

## Configuring Web Push Notifications

Gymlog uses the **Web Push API** with **VAPID** authentication (`web-push` + `public/sw.js`). Even without VAPID keys configured, **in-app notifications** still trigger automatically; configuring VAPID enables OS/browser push delivery even when the tab is closed.

### 1. Generate VAPID Keys

Run the built-in generator script:

```bash
npm run generate:vapid
```

This prints a JSON pair:

```json
{
  "publicKey": "...",
  "privateKey": "..."
}
```

### 2. Add Keys to `.env`

```env
VAPID_SUBJECT=mailto:admin@your-domain.com
VAPID_PUBLIC_KEY=your_generated_public_key
VAPID_PRIVATE_KEY=your_generated_private_key
```

> `VAPID_SUBJECT` must be a `mailto:` email address or `https://` origin URL identifying your deployment to browser push services (FCM, Mozilla AutoPush, Apple APNs Web Push).

### 3. Browser & Transport Requirements

- **HTTPS Required in Production**: Service Workers (`public/sw.js`) and `PushManager` require a secure context (`https://`), except `http://localhost` / `http://127.0.0.1` during local development.
- **Reverse Proxies**: If running behind Nginx, Caddy, or a load balancer terminating TLS, add its IP/CIDR to `TRUSTED_PROXIES` (e.g. `TRUSTED_PROXIES=loopback` or `10.0.0.0/8`) and forward `X-Forwarded-For` and `X-Forwarded-Proto: https` so both client IP rate limiting and `Secure` session cookies work properly.
- **Subscribe in UI**:
  1. Sign in and open **Reminders**.
  2. Click **Enable Push on This Browser** and grant browser notification permission.
  3. Click **Send Test Push** to confirm delivery through `sw.js`.
- **iOS / Safari Note**: On iOS/iPadOS 16.4+, Web Push requires adding the site to the Home Screen first ("Add to Home Screen") and enabling notifications from the installed PWA.

---

## Running & Testing

```bash
# Typecheck server + client
npm run typecheck

# Run automated security, compression, proxy IP, reminder, and API tests
npm test

# Build frontend (Vite) and backend (TypeScript)
npm run build

# Start production server (serves API + built SPA on PORT, default 3000)
npm start
```

For hot-reloading development:

```bash
# Terminal 1: API server
npm run dev

# Terminal 2: Vite dev server (proxies /api to http://localhost:3000)
npm run dev:client
```
