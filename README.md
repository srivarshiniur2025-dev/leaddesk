# LeadDesk

LeadDesk is a lead management application for collecting, organising, tracking and managing customer enquiries. Visitors send an enquiry through a public form; an administrator signs in to a private dashboard to search, filter and review leads, move them through a simple sales pipeline and export them to CSV.

It is built with Next.js (App Router), TypeScript, Tailwind CSS and MongoDB Atlas, with Upstash Redis for rate limiting.

## Table of contents

1. [Features](#1-features)
2. [Tech stack](#2-tech-stack)
3. [Project structure](#3-project-structure)
4. [Installation and local setup](#4-installation-and-local-setup)
5. [Environment variables](#5-environment-variables)
6. [API endpoints](#6-api-endpoints)
7. [Database design](#7-database-design)
8. [Testing](#8-testing)
9. [Security](#9-security)
10. [Deployment](#10-deployment)
11. [Future improvements](#11-future-improvements)
12. [AI assistance disclosure](#12-ai-assistance-disclosure)
13. [Scalability](#13-scalability)

---

## 1. Features

### Public enquiry form

The home page (`/`) has an enquiry form with six required fields: full name, email address, phone number, company name, budget and message. Budget is a dropdown with five ranges, from "Below ₹50,000" to "Above ₹10 lakh". The database stores stable values such as `1l_to_5l` rather than the display labels. After a successful submission the form shows a confirmation.

### Browser and server-side validation

The form and the API use **the same Zod schema** (`lib/validation/lead.schema.ts`), so the rules can't drift apart:

| Field   | Rule |
| ------- | ---- |
| Name    | Required, at most 100 characters |
| Email   | Required, valid email, at most 254 characters, stored in lowercase |
| Phone   | Required, a 10-digit Indian mobile number starting with 6, 7, 8 or 9 |
| Company | Required, at most 100 characters |
| Budget  | Required, one of the five allowed values |
| Message | Required, at most 2,000 characters |

In the browser, React Hook Form validates each field when the user leaves it and shows the error next to the field. On the server, `POST /api/leads` validates the same rules again and rejects unknown fields, so a client can't set server-controlled values such as `status`. Text is trimmed before it is saved.

### Duplicate lead detection within 24 hours

A repeat enquiry doesn't create a second lead. If a lead was **created in the last 24 hours** with the same email (letter case doesn't matter) or the same phone number, that lead is updated with the new details and message. Its status, status history and creation date stay as they were. If the email matches one recent lead and the phone matches another, only the lead with the matching email is updated, so two people's leads are never merged. A submission that matches only older leads creates a new lead. See [Database design](#duplicate-detection) for how this works.

### Honeypot spam protection

The form contains a hidden `website` field that people never see but many bots fill in. The **server** checks it. A submission with this field filled is rejected with a generic error, before it counts towards the rate limit or touches the database.

### IP-based rate limiting

Each client can send **5 enquiries per rolling hour**, and the 6th gets `429 Too Many Requests` with a `Retry-After` header. Admin sign-in is limited to **5 attempts per 15 minutes**. Limits are stored in Upstash Redis, so they apply across all server instances. If Redis is unreachable or not configured, requests are refused with `503` instead of being let through without a limit.

### Secure admin authentication

There is one administrator, who signs in at `/admin/login` with a password. Only a bcrypt hash of the password is stored, in an environment variable. A successful sign-in sets a signed, HttpOnly session cookie that lasts 8 hours. Visitors without a valid session are redirected from `/admin` to the login page, and every admin API endpoint answers `401` without one.

### Admin dashboard

`/admin` shows:

- summary cards with the total number of leads and the count per status
- a table of leads, newest first, 10 per page, with pagination
- a details dialog with the full message and the lead's status history
- Refresh, Export CSV and Sign out buttons

### Lead search and filtering

- **Search** matches part of a lead's name, email or phone number, ignoring letter case. Phone searches also work with spaces or dashes, for example `98765 43210`. The search runs as you type, with a short delay.
- **Filters** narrow the list by budget range and by status, alone or combined with search.

### Lead status management

Each lead has one of four statuses: **New**, **Contacted**, **Qualified** or **Lost**. The administrator can change it from the table or the details dialog. Every change is added to the lead's status history with a timestamp. Choosing the status a lead already has changes nothing and adds no history entry.

### Qualified-lead webhook

When a lead changes to **Qualified** from another status, LeadDesk POSTs a `lead.qualified` event to `WEBHOOK_URL`. The event contains the lead's ID, name, email, company, budget and status, plus a timestamp and a unique `eventId`. A lead that is already qualified triggers nothing, and simultaneous identical updates produce exactly one event.

Delivery uses a durable outbox in MongoDB and never delays the status change. Failed deliveries are retried with exponential backoff, up to 8 attempts. See [Webhook delivery](#webhook-delivery) for how this works and [OPERATIONS.md](OPERATIONS.md) for how to run it.

### Daily lead summary

Every day at 18:30 India time, a scheduled job counts the leads created the previous day (00:00 to 24:00 IST). It reports the total, the count per status and the count per budget range, and writes the result to the server logs.

### CSV export

**Export CSV** downloads every lead that matches the current search and filters, not just the visible page, as `leaddesk-leads-YYYY-MM-DD.csv`. The file is UTF-8 with a byte order mark, so Excel shows "₹" correctly. It has the columns `name, email, phone, company, budget, message, status, createdAt, updatedAt`. Values are escaped, and protected against spreadsheet formula injection (see [Security](#csv-formula-injection-prevention)).

---

## 2. Tech stack

| Area            | Technology |
| --------------- | ---------- |
| Framework       | [Next.js 16](https://nextjs.org) (App Router, Route Handlers, Turbopack) |
| Language        | TypeScript 5 |
| Frontend        | React 19, Tailwind CSS 4, React Hook Form 7 |
| Backend         | Next.js Route Handlers (`app/api/*`), running on Node.js |
| Database        | MongoDB Atlas, through the official MongoDB Node.js driver 7 |
| Rate limiting   | Upstash Redis (`@upstash/redis`), using a sliding-window limiter written for this project |
| Authentication  | bcrypt (password hashing), jose (signed JWT session tokens in an HttpOnly cookie) |
| Validation      | Zod 4, shared by the browser and the server |
| Scheduled jobs  | Vercel Schedules (Beta), configured in `vercel.json` |
| Testing         | Vitest 4, mongodb-memory-server (a temporary MongoDB replica set for integration tests) |
| Code quality    | ESLint 10 (`eslint-config-next`), TypeScript compiler checks |
| Deployment      | Prepared for Vercel; current revision not verified (see [Deployment](#10-deployment)) |

---

## 3. Project structure

```
app/
  page.tsx                  Home page with the public enquiry form
  admin/page.tsx            Admin dashboard (requires a session)
  admin/login/page.tsx      Admin sign-in page
  api/
    leads/route.ts          POST: submit an enquiry. GET: list leads (admin)
    leads/[id]/route.ts     GET: one lead. PATCH: change its status (admin)
    leads/export/route.ts   GET: CSV export (admin)
    auth/login/route.ts     POST: sign in
    auth/logout/route.ts    POST: sign out
    health/route.ts         GET: database connection check
    cron/daily/route.ts     GET: daily lead summary (scheduled, needs CRON_SECRET)
    cron/webhooks/route.ts  GET: send due webhook jobs (scheduled, needs CRON_SECRET)
    webhook-jobs/route.ts   GET: list webhook jobs (admin)
    webhook-jobs/[id]/retry/route.ts  POST: send a failed webhook job again (admin)
components/
  leads/                    The enquiry form
  admin/                    Sign-in form, dashboard, table, filters, dialog, export button
  ui/                       Shared building blocks (buttons, inputs, alerts, icons)
lib/
  api/                      JSON responses, central error handling, request body parsing
  api-client/               Browser-side calls to the API (timeouts, error messages)
  auth/                     Password checks, signed session cookies, scheduled-request check
  config/env.ts             Validated, server-only environment variables
  db/                       MongoDB connection, the collections and their indexes
  errors/                   Application error classes (each maps to an HTTP status)
  leads/                    Save an enquiry, list, get, change status, export
  rate-limit/               Redis sliding-window rate limiter and its two policies
  reports/                  Daily lead summary
  webhooks/                 Webhook outbox: build, send, retry and list jobs
  security/                 Honeypot check, trusted client IP detection, same-origin check
  utils/                    CSV encoding, regex escaping, formatting
  validation/               Zod schemas for the form, login and query parameters
types/                      Shared TypeScript types (lead, API responses, webhook jobs)
tests/
  unit/                     Unit tests
  integration/api/          Route tests that call the real route handlers
  integration/webhooks/     Webhook delivery and retry tests
  helpers/                  Temporary MongoDB setup and test data factory
  mocks/                    In-memory Redis replacement and the server-only stub
.env.example                Template listing every environment variable (no real values)
vercel.json                 Vercel schedules for the daily summary and webhook deliveries
OPERATIONS.md               Plain-language guide to the automated tasks
vitest.config.mts           Test configuration
```

Modules that must stay on the server, such as the database code, session handling and environment variables, import `server-only`. Importing them from browser code fails the build.

---

## 4. Installation and local setup

### Prerequisites

- **Node.js 20.19 or later** (developed on Node.js 24) and npm
- A **MongoDB Atlas** cluster; the free tier is enough
- An **Upstash Redis** database; the free tier is enough. It's needed even locally, because enquiries and sign-ins are refused without rate limiting.

### Step 1: Clone the repository

```bash
git clone <your-repository-url> leaddesk
cd leaddesk
```

### Step 2: Install dependencies

```bash
npm install
```

### Step 3: Configure environment variables

Copy the template to `.env.local`. This file is git-ignored, so your values are never committed.

```bash
# macOS / Linux
cp .env.example .env.local

# Windows PowerShell
Copy-Item .env.example .env.local
```

Then fill in every value in `.env.local`. [Environment variables](#5-environment-variables) explains each one. Two values need a command:

```bash
# SESSION_SECRET: a random 64-character string
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# ADMIN_PASSWORD_HASH: a bcrypt hash of the admin password you choose
node -e "require('bcrypt').hash(process.argv[1], 12).then(console.log)" "your-admin-password"
```

Paste the hash into `.env.local` and **escape every `$` as `\$`**. Next.js expands `$NAME` in `.env` files, and an unescaped hash would be corrupted.

### Step 4: Start the development server

```bash
npm run dev
```

Open:

- http://localhost:3000 for the enquiry form
- http://localhost:3000/api/health to confirm the database connection (it returns `"database": "connected"`)
- http://localhost:3000/admin for the dashboard; sign in with the password you hashed

> During `npm run dev`, every local request counts as the same client for rate limiting, so you can send 5 enquiries per hour in total.

### Step 5: Run the automated tests

```bash
npm test
```

The tests need no external services and no `.env.local`. On the first run, mongodb-memory-server downloads a MongoDB binary (about 100 MB) into the npm cache.

### All scripts

| Command                    | What it does                          |
| -------------------------- | ------------------------------------- |
| `npm run dev`              | Start the development server          |
| `npm run build`            | Create a production build             |
| `npm run start`            | Serve the production build            |
| `npm run lint`             | Run ESLint                            |
| `npm run typecheck`        | Run the TypeScript compiler (no emit) |
| `npm test`                 | Run all tests once                    |
| `npm run test:unit`        | Run only the unit tests               |
| `npm run test:integration` | Run only the integration tests        |
| `npm run test:watch`       | Run tests in watch mode               |

---

## 5. Environment variables

All variables are read on the server only. None of them use the `NEXT_PUBLIC_` prefix, so they're never sent to the browser. They are validated when first used, and an invalid configuration produces an error that names the variable but never shows its value.

| Variable                   | Required | Purpose |
| -------------------------- | -------- | ------- |
| `MONGODB_URI`              | Yes      | MongoDB Atlas connection string (`mongodb+srv://…`), from Atlas → Connect → Drivers |
| `MONGODB_DB_NAME`          | Yes      | Name of the database that holds the `leads` collection |
| `UPSTASH_REDIS_REST_URL`   | Yes      | REST URL of the Upstash Redis database used for rate limiting (must be `https`) |
| `UPSTASH_REDIS_REST_TOKEN` | Yes      | REST token for that Upstash database |
| `ADMIN_PASSWORD_HASH`      | Yes      | bcrypt hash of the admin password, never the password itself |
| `SESSION_SECRET`           | Yes      | Random string of at least 32 characters used to sign session tokens. Changing it signs the admin out |
| `TRUSTED_IP_HEADER`        | Optional | Name of the header your reverse proxy sets to the real client IP, such as `x-real-ip`. Leave unset on Vercel |
| `WEBHOOK_URL`              | For webhooks | Where `lead.qualified` events are POSTed. Must be `https` in production. While it is missing, jobs wait without using up attempts |
| `WEBHOOK_SIGNING_SECRET`   | Optional | At least 32 characters. When set, each webhook carries `X-LeadDesk-Signature: sha256=<HMAC of the body>` |
| `CRON_SECRET`              | For scheduled jobs | At least 16 characters, no spaces. Vercel sends it as `Authorization: Bearer <CRON_SECRET>`; the cron endpoints refuse requests without it |

`NODE_ENV` and `VERCEL` are set automatically by Next.js and Vercel; you don't configure them. In production, `NODE_ENV=production` makes the session cookie `Secure`. On Vercel, `VERCEL=1` makes the app read the client IP from Vercel's `x-vercel-forwarded-for` header.

---

## 6. API endpoints

| Method  | Endpoint            | Access | Purpose |
| ------- | ------------------- | ------ | ------- |
| `POST`  | `/api/leads`        | Public | Submit an enquiry |
| `GET`   | `/api/leads`        | Admin  | One page of leads with search, filters, pagination and summary counts |
| `GET`   | `/api/leads/export` | Admin  | Every matching lead as a CSV download |
| `GET`   | `/api/leads/[id]`   | Admin  | One lead with its message and status history |
| `PATCH` | `/api/leads/[id]`   | Admin  | Change a lead's status |
| `POST`  | `/api/auth/login`   | Public | Sign in and receive the session cookie |
| `POST`  | `/api/auth/logout`  | Public | Clear the session cookie |
| `GET`   | `/api/health`       | Public | Check the database connection |
| `GET`   | `/api/cron/daily`   | Cron   | Yesterday's lead summary (Asia/Kolkata) |
| `GET`   | `/api/cron/webhooks` | Cron  | Send webhook jobs that are due |
| `GET`   | `/api/webhook-jobs` | Admin  | List webhook jobs, newest first |
| `POST`  | `/api/webhook-jobs/[id]/retry` | Admin | Send a failed webhook job again |

"Admin" means the request must carry a valid session cookie, which the browser sends automatically after sign-in. Without one the API answers `401`. "Cron" means the request must carry `Authorization: Bearer <CRON_SECRET>`; a missing or wrong secret gets `401`, and a server without a valid `CRON_SECRET` answers `503`.

### Response format

Every JSON response uses the same envelope:

```json
{ "success": true, "data": { } }
```

```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": { "phone": ["…"] } } }
```

`details` lists field errors and is only present for validation errors. Unexpected errors return a generic `500` message; internal details are logged on the server and never returned.

### `POST /api/leads`

Request body (JSON):

```json
{
  "name": "Asha Rao",
  "email": "asha@example.com",
  "phone": "9876543210",
  "company": "Acme Pvt. Ltd.",
  "budget": "1l_to_5l",
  "message": "We need a CRM integration.",
  "website": ""
}
```

`budget` is one of `under_50k`, `50k_to_1l`, `1l_to_5l`, `5l_to_10l`, `over_10l`. `website` is the honeypot and must be empty or left out.

| Status | When |
| ------ | ---- |
| `201`  | Saved: `{ "received": true }`. The response is the same for new and repeat enquiries, so it doesn't reveal which details are already stored |
| `400`  | Malformed JSON, invalid fields, or a filled honeypot |
| `429`  | More than 5 submissions from this client in the last hour (with `Retry-After`) |
| `503`  | Rate limiting is unavailable, or the client IP can't be identified |

### `GET /api/leads`

| Parameter | Description |
| --------- | ----------- |
| `search`  | Part of a name, email or phone number (at most 100 characters) |
| `budget`  | One of the budget values above; a short form such as `1L-5L` also works |
| `status`  | `new`, `contacted`, `qualified` or `lost` |
| `page`    | Page number, starting at 1 (default 1) |
| `limit`   | Leads per page, 1 to 50 (default 10) |

Example: `/api/leads?search=arun&budget=1l_to_5l&status=new&page=1&limit=10`

The response contains `leads` (without message and history), `pagination` (page, limit, total, totalPages, hasPreviousPage, hasNextPage) and `summary` (total and per-status counts across all leads, regardless of filters). Unknown or repeated parameters are rejected with `400`.

### `GET /api/leads/export`

Accepts the same `search`, `budget` and `status` parameters, but no `page` or `limit`: it always returns every matching lead, newest first. The response is `text/csv; charset=utf-8` with `Content-Disposition: attachment; filename="leaddesk-leads-YYYY-MM-DD.csv"` (UTC date) and `Cache-Control: no-store`. When nothing matches, the file contains only the header row.

### `GET /api/leads/[id]` and `PATCH /api/leads/[id]`

`id` must be a 24-character MongoDB ObjectId; anything else gets `400`, and an unknown id gets `404`.

`PATCH` body: `{ "status": "contacted" }`. The response contains the updated `lead` and `changed`, which is `false` when the lead already had that status and nothing was written.

### `POST /api/auth/login` and `POST /api/auth/logout`

Login body: `{ "password": "…" }`.

| Status | When |
| ------ | ---- |
| `200`  | Signed in; the response sets the session cookie |
| `400`  | Missing or invalid password field, or malformed JSON |
| `401`  | Wrong password (generic message) |
| `429`  | More than 5 attempts from this client in 15 minutes |
| `503`  | Sign-in configuration or rate limiting is unavailable |

Logout expires the session cookie. `PATCH`, login and logout also answer `403` when the browser reports that the request came from another website.

### `GET /api/health`

Returns `{ "status": "ok", "database": "connected" }` when MongoDB responds to a ping.

### `GET /api/cron/daily`

Counts the leads created on the previous calendar day in Asia/Kolkata, from 00:00 IST (inclusive) to the next 00:00 IST (exclusive), in one MongoDB aggregation. Every status and budget is listed, with zeros where there are none:

```json
{
  "success": true,
  "data": {
    "date": "2026-03-23",
    "timeZone": "Asia/Kolkata",
    "from": "2026-03-22T18:30:00.000Z",
    "to": "2026-03-23T18:30:00.000Z",
    "totalLeads": 3,
    "byStatus": { "new": 1, "contacted": 1, "qualified": 1, "lost": 0 },
    "byBudget": { "under_50k": 0, "50k_to_1l": 1, "1l_to_5l": 2, "5l_to_10l": 0, "over_10l": 0 }
  }
}
```

The status counts are the leads' statuses when the summary runs. If the database fails, the endpoint answers `500` with the generic error message and logs the cause.

### `GET /api/cron/webhooks`

Sends due webhook jobs, at most 25 per run and for at most about 45 seconds, and returns `{ "delivered": n, "retrying": n, "failed": n }`. It answers `503` when `WEBHOOK_URL` is missing or invalid; waiting jobs are left untouched.

### `GET /api/webhook-jobs` and `POST /api/webhook-jobs/[id]/retry`

The list accepts `status` (`pending`, `processing`, `delivered` or `failed`) and `limit` (1 to 100, default 20). Each job shows its state, the number of attempts, the next and last attempt times, the last error, and the payload.

Retry works only on a `failed` job. It resets the job to `pending` with a fresh set of attempts and sends it after the response. It answers `409` for a job in any other state and `404` for an unknown id. Like `PATCH`, it refuses cross-site requests with `403`.

---

## 7. Database design

Leads are stored in the `leads` collection. Webhook jobs are stored in `webhook_jobs` (see [Webhook delivery](#webhook-delivery)).

### Lead document

```jsonc
{
  "_id": ObjectId("…"),
  "name": "Asha Rao",
  "email": "asha@example.com",          // always lowercase
  "phone": "9876543210",                // 10 digits, no spaces
  "company": "Acme Pvt. Ltd.",
  "budget": "1l_to_5l",                 // stable value; the label is shown in the UI
  "message": "We need a CRM integration.",
  "source": "website",                  // set by the server for form enquiries
  "status": "contacted",
  "statusHistory": [                    // oldest first
    { "status": "new",       "changedAt": ISODate("2026-03-01T09:00:00Z") },
    { "status": "contacted", "changedAt": ISODate("2026-03-02T11:30:00Z") }
  ],
  "duplicateKeys": { "email": "asha@example.com", "phone": "9876543210" }, // internal
  "createdAt": ISODate("2026-03-01T09:00:00Z"),
  "updatedAt": ISODate("2026-03-02T11:30:00Z")
}
```

### Status values

| Value       | Label     |
| ----------- | --------- |
| `new`       | New (every lead starts here) |
| `contacted` | Contacted |
| `qualified` | Qualified |
| `lost`      | Lost |

A status change is a single atomic MongoDB update. It sets `status` and `updatedAt` and adds an entry to `statusHistory`, but only if the lead doesn't already have that status. Repeated or simultaneous identical requests therefore add exactly one history entry.

The update runs inside a **MongoDB transaction** together with the insertion of a webhook job when the new status is `qualified`, so the status change and its job are saved together or not at all. Transactions need a replica set. MongoDB Atlas clusters always are one, and the tests start a single-node replica set.

### Timestamps

- `createdAt`: set once when the lead is created and never changed.
- `updatedAt`: set when the lead is created, when a repeat enquiry updates it, and when its status changes.
- `statusHistory[].changedAt`: when each status was set; the first entry is the creation time.

All dates are stored as MongoDB dates (UTC) and sent to the browser as ISO 8601 strings.

### Duplicate detection

Implemented in `lib/leads/save-lead-enquiry.ts`:

1. When a lead is created, it stores the email and phone it was created with in `duplicateKeys`. This field is internal and never returned by the API or exported.
2. On each new enquiry, the server first releases the keys of any lead **older than 24 hours** that holds this email or phone.
3. It then looks for a lead created in the last 24 hours with this **email**. If there isn't one, it looks for one with this **phone**. The first match is updated: name, email, phone, company, budget, message and `updatedAt` change, while `status`, `statusHistory`, `source` and `createdAt` stay the same.
4. If nothing matches, a new lead is inserted with status `new`.

**Unique indexes** on `duplicateKeys.email` and `duplicateKeys.phone` make this safe when the same enquiry arrives several times at once. Only one insert can succeed; the others are rejected by the index, retry, and update the lead that was just created. A test sends ten identical enquiries at the same moment and checks that exactly one lead exists.

Matching uses the current duplicate keys, synchronized when contact details change. In an email/phone conflict the email-matched lead retains its own phone. Existing stale keys require reconciliation before deploying against historical data. Leads saved before this rule existed have no `duplicateKeys` and are not matched.

### Indexes

| Index                    | Purpose |
| ------------------------ | ------- |
| `duplicate_email_unique` | Unique on `duplicateKeys.email` (only for leads that have it): duplicate detection |
| `duplicate_phone_unique` | Unique on `duplicateKeys.phone` (only for leads that have it): duplicate detection |
| `created_at_desc`        | `{ createdAt: -1, _id: -1 }`: newest-first list and stable pagination |
| `status_created_at_desc` | `{ status: 1, createdAt: -1 }`: list filtered by status |
| `budget_created_at_desc` | `{ budget: 1, createdAt: -1 }`: list filtered by budget |

The indexes are created automatically the first time the server uses the collection. An `email_unique` index left by an earlier version of the app is dropped at the same time.

### Webhook delivery

Implemented in `lib/webhooks/` as a **transactional outbox**:

1. **Queue.** When a lead changes to `qualified`, the same transaction that updates the lead inserts a `webhook_jobs` document. The job holds a snapshot of the payload, `status: "pending"` and `attempts: 0`. Its `_id` doubles as the payload's `eventId`. A lead that was already qualified matches no update, so no job is created.
2. **Send soon.** The `PATCH` route returns immediately, then uses Next.js `after()` to try that one job once the response has been sent.
3. **Send reliably.** `after()` is best-effort on serverless platforms, so a schedule also calls `GET /api/cron/webhooks` every 15 minutes. It sends every job that is due. No retry depends on a timer in memory.
4. **Claim.** A worker claims a job with one atomic `findOneAndUpdate`. The claim sets `status: "processing"`, a random `lockId`, a 60-second `lockedUntil` lease, and increments `attempts`. Two workers can never send the same job at the same time.
5. **Record.** The worker records the result only if it still holds the claim:
   - a 2xx response marks the job `delivered`
   - any other result (non-2xx, redirect, 10-second timeout, network error) stores `lastError` and schedules `nextAttemptAt`
   - after the 8th failed attempt, the job is `failed`
6. **Recover.** If a worker stops mid-delivery, its lease expires and the next run takes the job over. If that was the final attempt, the job is marked `failed`.

Retry delays double from 5 minutes (5, 10, 20, 40, 80, 160, 320 minutes, never more than 6 hours), so 8 attempts span about 10.6 hours plus up to 15 minutes per wait for the schedule.

Delivery is **at least once**: a worker that stops after sending but before recording the result causes one repeat. Receivers should ignore repeats using `eventId` (also sent as the `X-LeadDesk-Event-Id` header).

```jsonc
// webhook_jobs document
{
  "_id": ObjectId("…"),               // also payload.eventId
  "event": "lead.qualified",
  "leadId": ObjectId("…"),
  "payload": { "event": "lead.qualified", "eventId": "…", "leadId": "…", "name": "…", "email": "…",
               "company": "…", "budget": "1l_to_5l", "status": "qualified", "timestamp": "2026-03-23T10:00:00.000Z" },
  "status": "pending",                // pending | processing | delivered | failed
  "attempts": 1,
  "nextAttemptAt": ISODate("…"),      // null once delivered or failed
  "lockedUntil": null, "lockId": null,
  "lastAttemptAt": ISODate("…"),
  "lastError": "HTTP 503 Service Unavailable",
  "deliveredAt": null,
  "createdAt": ISODate("…"), "updatedAt": ISODate("…")
}
```

Indexes on `webhook_jobs`:

| Index | Purpose |
| ----- | ------- |
| `status_next_attempt` | `{ status: 1, nextAttemptAt: 1 }`: finding due jobs |
| `status_locked_until` | `{ status: 1, lockedUntil: 1 }`: finding expired claims |
| `created_at_desc` | `{ createdAt: -1, _id: -1 }`: newest-first job list |
| `status_created_at_desc` | `{ status: 1, createdAt: -1 }`: job list filtered by state |

---

## 8. Testing

### Commands

```bash
npm test                   # all tests
npm run test:unit          # unit tests only
npm run test:integration   # integration tests only
```

Tests run with **Vitest** in a Node environment and need no external services:

- **MongoDB:** integration tests that touch the database start a temporary single-node MongoDB replica set with mongodb-memory-server, empty it before every test and stop it afterwards. Real data is never used.
- **Redis:** Upstash Redis is replaced by an in-memory fake (`tests/mocks/fake-upstash-redis.ts`).
- **Webhook receiver:** outgoing webhook requests are intercepted by replacing `fetch` with a Vitest mock, so no real network request is ever sent.
- **Time:** tests that depend on time, such as rate-limit windows, session expiry and webhook retry delays, control the clock instead of waiting.

### Verified results

Historical reported run on 23 December 2026 (before the assignment-completion changes; rerun required):

```
Test Files  25 passed (25)
     Tests  353 passed (353)
```

Of these, 154 tests in 15 files are unit tests (`tests/unit`) and 199 tests in 10 files are integration tests (`tests/integration`). `npm run typecheck`, `npm run lint` and `npm run build` also completed without errors.

| Test file | Tests | What it covers |
| --------- | ----: | -------------- |
| `integration/api/leads-route.test.ts` | 27 | Enquiry validation and malformed JSON, honeypot, 5-per-hour limit, window expiry, failing closed |
| `integration/api/leads-duplicates.test.ts` | 15 | 24-hour duplicate rule by email and phone, letter case, email/phone conflict, outside the window, simultaneous submissions |
| `integration/api/admin-leads.test.ts` | 57 | Admin authentication, newest first, search, filters, pagination, invalid ids, status changes and history |
| `integration/api/admin-leads-export.test.ts` | 23 | Export authentication, headers and filename, filters, all records, escaping, formula injection, empty exports |
| `integration/api/auth-login-route.test.ts` | 20 | Correct, wrong and missing password; cookie flags; Secure in production; login rate limit |
| `integration/api/auth-logout-route.test.ts` | 3 | Cookie cleared on logout, cross-site logout refused |
| `integration/api/lead-qualified-webhook.test.ts` | 8 | Job queued on qualification and sent after the response, exact payload, no job when already qualified or for other statuses, one job for simultaneous updates, status change succeeds when the receiver is down |
| `integration/webhooks/process-webhook-jobs.test.ts` | 20 | Delivery and request headers, signature, failure kinds (5xx, redirect, network, timeout), retry then success, backoff and the 8-attempt limit, missing or invalid configuration, concurrent workers, expired claims, batch order |
| `integration/api/cron-daily.test.ts` | 11 | Missing, wrong and unconfigured cron secret, valid summary, grouping by status and budget, IST day boundaries, database failure |
| `integration/api/webhook-operations.test.ts` | 15 | Cron webhook endpoint, admin job list and filters, manual retry and its error cases |
| `unit/reports/previous-kolkata-day.test.ts` | 7 | India-time "yesterday" calculation and its boundaries |
| `unit/auth/session.test.ts` | 25 | Token signing and verification, expired, tampered and forged tokens, cookie settings |
| `unit/validation/lead.schema.test.ts` | 34 | Enquiry, status and id validation rules |
| `unit/utils/csv.test.ts` | 13 | CSV quoting, line breaks, formula protection |
| `unit/security/client-ip.test.ts` | 10 | Trusted client IP detection, IPv6 grouping |
| `unit/api-client/admin-leads.test.ts` | 10 | Dashboard API calls and CSV download handling |
| `unit/api-client/leads.test.ts` | 8 | Enquiry form API calls, errors, timeouts |
| `unit/config/env.test.ts` | 15 | Environment validation (database, auth, webhook, cron) without leaking values |
| `unit/rate-limit/sliding-window.test.ts` | 7 | Sliding-window limiter, including Redis failures |
| `unit/api/responses.test.ts` | 7 | Error-to-response conversion |
| `unit/security/honeypot.test.ts` | 5 | Honeypot check |
| `unit/api-client/auth.test.ts` | 4 | Sign-in API calls |
| `unit/db/mongodb.test.ts` | 4 | Connection reuse and retry |
| `unit/auth/password.test.ts` | 2 | bcrypt hashing and verification |
| `unit/validation/auth.schema.test.ts` | 3 | Login validation |

### Not covered by automated tests

- React components (enquiry form, dashboard, export button) have no component or end-to-end browser tests. They were checked manually in the browser during development.
- `GET /api/health` has no test.
- Real Upstash and MongoDB Atlas services, and real webhook receivers, are not contacted by the tests, by design.
- The Vercel schedules themselves can't run locally. The tests call the cron endpoints directly with the same `Authorization` header Vercel sends.
- No code coverage percentage is measured.

---

## 9. Security

### Password hashing

The admin password is never stored. Only a **bcrypt** hash (cost 12) is kept in `ADMIN_PASSWORD_HASH`, and sign-in compares the submitted password with `bcrypt.compare`. The password is never logged, and a wrong password gets the same generic message every time.

### Session security

- After sign-in, the server issues a **JWT signed with HS256** using `SESSION_SECRET`. It contains only standard claims (issuer, audience, subject `admin`, issued-at, expiry) and no password, hash or personal data.
- Verification pins the algorithm, so tokens with `alg: none` or another algorithm are refused. It also checks issuer, audience and subject, and requires an expiry no more than 8 hours after issue.
- The cookie `leaddesk_session` is **HttpOnly** (unreadable by JavaScript), **SameSite=Lax**, **Secure** in production, and lasts 8 hours.
- State-changing admin requests (`PATCH`, login, logout) are refused with `403` when the browser's `Sec-Fetch-Site` or `Origin` header shows they came from another site. This is CSRF protection on top of SameSite.
- Admin pages check the session on the server before rendering, and every admin API endpoint checks it again.

**Known limitation:** sessions are stateless. Logout removes the cookie from the browser, but a copied token remains valid until it expires (at most 8 hours). Changing `SESSION_SECRET` invalidates every session immediately.

### Server-side validation

- Every request body and query string is validated with Zod on the server, whatever the browser did. Unknown fields and repeated query parameters are rejected.
- MongoDB filters are built only from validated plain values, never from client-supplied objects, so operator injection such as `search[$ne]=` is impossible. Search text is escaped before it is used in a regular expression, so it is always matched literally.
- Error responses never include stack traces, database errors or configuration details.

### Rate limiting

- Enquiries are limited to 5 per client per rolling hour and admin sign-in to 5 per 15 minutes. The limiter is an exact sliding window stored in Redis, updated in one atomic transaction.
- The client IP is read only from the header set by the trusted proxy: `x-vercel-forwarded-for` on Vercel, or `TRUSTED_IP_HEADER`. A client-supplied `X-Forwarded-For` is never trusted.
- IPv6 addresses are grouped by their /64 network, so rotating addresses inside one network doesn't bypass the limit.
- The limiter **fails closed**. If Redis is down, Upstash isn't configured, or the client IP can't be identified, the request is refused with `503` instead of being allowed without a limit.

### Honeypot protection

The hidden `website` field is checked **on the server**, so bots that skip the browser are caught too. A filled honeypot gets a generic `400` that doesn't mention the honeypot, isn't counted towards the rate limit, and is never saved. The field is never stored.

### CSV formula injection prevention

Spreadsheet programs run cells that start with certain characters as formulas. In the export, every value that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading `'`, so it is shown as text. Every cell is wrapped in double quotes with inner quotes doubled, so commas, quotes and line breaks stay inside their cell. Export responses are sent with `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

### Secrets

Secrets are read only through `lib/config/env.ts`, which is server-only. `.env.local` is git-ignored, and `.env.example` contains only placeholders.

---

## 10. Deployment

**Production deployment of this revision is not verified.** Candidate deployment URL: https://leaddesk-tau.vercel.app/ (verify before submission). The production build has been verified locally with `npm run build`.

The app is prepared for **Vercel**: it reads the client IP from Vercel's `x-vercel-forwarded-for` header automatically. To deploy:

1. Push the repository to GitHub (without `.env.local`).
2. In Vercel, choose **Add New → Project** and import the repository. Vercel detects Next.js, so the default build settings (`npm run build`) work.
3. Under **Settings → Environment Variables**, add:
   - `MONGODB_URI`
   - `MONGODB_DB_NAME`
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`
   - `ADMIN_PASSWORD_HASH`: paste the hash as it is. The `\$` escaping is only needed in `.env` files.
   - `SESSION_SECRET`: use a new random value for production.
   - `CRON_SECRET`, `WEBHOOK_URL` and optionally `WEBHOOK_SIGNING_SECRET` (see [Environment variables](#5-environment-variables)).
4. In MongoDB Atlas, under **Network Access**, allow connections from Vercel. Vercel doesn't use fixed IP addresses on its standard plans, so this usually means allowing `0.0.0.0/0` and relying on the database user's strong password.
5. Deploy, then open `https://<your-deployment>/api/health` and check that it reports `"database": "connected"`.

### Scheduled jobs

`vercel.json` defines two Vercel **Schedules**. When `CRON_SECRET` is set, Vercel sends it as `Authorization: Bearer <CRON_SECRET>` with every scheduled request.

| Name | Schedule | Time zone | Calls |
| ---- | -------- | --------- | ----- |
| `daily-lead-summary` | `30 18 * * *` | `Asia/Kolkata` (18:30 IST = 13:00 UTC) | `GET /api/cron/daily` |
| `webhook-deliveries` | `*/15 * * * *` | UTC | `GET /api/cron/webhooks` |

Points to know before relying on them:

- **Beta.** Schedules is a Beta Vercel feature. On the Hobby plan, a run can start up to 15 minutes after its scheduled time.
- **Legacy Cron Jobs.** If Schedules isn't available, use `"crons": [{ "path": "/api/cron/daily", "schedule": "0 13 * * *" }]` instead. Legacy Cron Jobs always use UTC, and `0 13 * * *` is 18:30 IST.
  - On Hobby, legacy Cron Jobs run at most once a day, anywhere within the scheduled hour.
  - A 15-minute webhook schedule then needs a paid plan. Otherwise, retries would wait for the next status change or a manual retry.
- **Not verified.** Scheduled execution of this revision has not been verified.

[OPERATIONS.md](OPERATIONS.md) explains the automated tasks, how to find failed webhooks and what to do when a run fails.

To host somewhere other than Vercel, run `npm run build` and `npm run start` behind a reverse proxy. Set `TRUSTED_IP_HEADER` to the header that proxy sets to the real client IP. Without a trusted header, the API refuses enquiries and sign-ins in production because it can't rate limit clients reliably.

---

## 11. Future improvements

With two more days, I would add:

- **A dashboard page for webhook jobs and email notifications.** Failed webhook jobs can currently be inspected and retried only through the JSON API. I would add a page for them, and send the daily summary by email instead of only logging it.
- **Analytics and reporting.** The dashboard shows only counts per status, and the daily summary covers one day. I would add leads over time, conversion rates between statuses, and breakdowns by budget.
- **Role-based access for staff members.** There is one shared admin password. I would add individual staff accounts with roles (for example, viewer and manager) and server-side sessions that can be revoked, which would also remove the stateless-logout limitation.
- **Audit logs for lead changes.** Status changes are already recorded with timestamps in `statusHistory`. I would also record who made each change and log other changes, such as a repeat enquiry overwriting contact details.
- **Load testing and performance monitoring.** I would load-test the enquiry endpoint and the dashboard queries with realistic data volumes, and add error tracking and response-time monitoring in production.
- **Browser tests and coverage.** I would add component and end-to-end tests for the form and dashboard, and measure code coverage.
- **Streaming CSV export.** The export currently builds the whole file in memory. Streaming rows to the response would keep memory flat for very large exports.

---

## 12. AI assistance disclosure

LeadDesk was built with help from an AI coding assistant (the agent in the Cursor editor). The assistant wrote most of the code, tests and documentation, phase by phase, from requirements I wrote.

What I did myself:

- Wrote the requirements and security constraints for each phase: the enquiry form, duplicate detection, spam protection, admin authentication, the dashboard, CSV export, automated testing and this documentation.
- Made the design decisions when trade-offs came up. For example, I chose to switch duplicate detection to the 24-hour email-or-phone rule, and decided that the email match wins when an email and a phone point to two different leads.
- Reviewed the generated code, ran the application and the test suite, and asked for changes where something was unclear or wrong.

Using AI does not change who is responsible for this project. I am responsible for understanding, verifying and maintaining every part of the code, and AI assistance does not replace that responsibility.

---

## 13. Scalability

**How would LeadDesk handle 50,000 leads per day?**

That is about 0.6 enquiries per second on average, perhaps 10–20 per second at peaks. The write path already copes: route handlers are stateless and scale horizontally, each enquiry is a few indexed MongoDB operations, and rate limits live in Redis rather than server memory.

The pressure is on reads, as the collection grows by about 18 million leads a year:

- **Pagination:** replace `skip` with cursor pagination on `(createdAt, _id)`.
- **Summary counts:** keep per-status counters in a small document instead of aggregating every lead on each dashboard load.
- **Search:** case-insensitive "contains" regexes can't use an index, so I'd move search to MongoDB Atlas Search.
- **Export:** stream the CSV, or generate large exports in a background job.
- **Database:** use a dedicated Atlas tier, limit the connection pool per serverless instance, and serve dashboard reads from a secondary.
- **Side effects:** webhooks already go through a MongoDB outbox. At high volume I would move delivery to a dedicated queue with more workers than a 15-minute schedule allows.
- **Retention:** archive old leads.


## 14. Assignment completion

- [Part 3 — Bug hunt](BUG_HUNT.md)
- [Parts X1–X3](PART_X.md)
- [Operations guide](OPERATIONS.md)

ChatGPT assisted with the final static audit, duplicate-key code changes, regression tests, bug-hunt answer and automation proposal. These changes require candidate review and fresh test execution. Production credentials, actual SOP hours and live verification are not supplied by AI.
