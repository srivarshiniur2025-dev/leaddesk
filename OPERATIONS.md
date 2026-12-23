# LeadDesk operations guide

This guide explains the jobs LeadDesk runs on its own, and what to do when one of them goes wrong. It is written for the people who look after LeadDesk day to day; you don't need to read code to follow it.

> **Status:** these automated tasks are built and tested, but LeadDesk has **not been deployed yet**. The schedules below take effect only once the app runs on Vercel with the settings in [section 8](#8-required-settings-environment-variables).

---

## 1. What runs automatically

| Task | What it does | When |
| ---- | ------------ | ---- |
| **Qualified-lead notification (webhook)** | Tells another system (for example a CRM or a chat tool) that a lead has become **Qualified**, by sending the lead's details to an address you choose | Right after a lead is marked Qualified |
| **Webhook delivery check** | Sends any notifications that are waiting, including ones that failed earlier and are due to be tried again | Every 15 minutes |
| **Daily lead summary** | Counts the leads that came in yesterday, by status and by budget, and writes the result to the Vercel logs | Every day at 18:30 India time |

Vercel's scheduler starts the two scheduled tasks. Each scheduled request carries a secret password (`CRON_SECRET`), and LeadDesk ignores any request without it, so outsiders can't start these tasks.

---

## 2. When the daily summary runs

- **Every day at 18:30 India Standard Time (IST)**, which is **13:00 UTC**. India has no daylight saving time, so this never shifts.
- Vercel may start it a few minutes late. On the free (Hobby) plan it can start any time between **18:30 and 18:45 IST**.
- It always covers **the previous calendar day in India time**, from 00:00 to 24:00 IST. For example, the run on 24 March covers every lead created on 23 March IST, whatever time it actually starts.
- The summary shows:
  - the date it covers
  - the total number of leads created that day
  - how many of those leads are now **New, Contacted, Qualified** and **Lost**
  - how many fall into each **budget range**

  Every status and budget is listed, with 0 where there are none.
- The status counts show each lead's status **at the moment the summary runs**. A lead that arrived yesterday and was qualified this morning counts as Qualified.
- The summary is written to the **Vercel logs** as a line starting with `Daily lead summary:`. It is **not emailed or sent anywhere else**.

---

## 3. What happens when a lead becomes qualified

1. An administrator changes a lead's status to **Qualified** on the dashboard.
2. LeadDesk saves the new status and, **at the same moment**, saves a notification "job" in the database. The two are saved together: you never get one without the other.
3. The dashboard confirms the change straight away. It **does not wait** for the notification to be sent, so a slow or broken receiving system never holds up the dashboard.
4. Just after that, LeadDesk sends the notification to the address in `WEBHOOK_URL`. It contains:
   - the event name `lead.qualified`
   - an event ID
   - the lead's ID, name, email, company and budget
   - the status `qualified`
   - the time the lead was qualified
5. If the receiving system confirms it got the notification, the job is marked **delivered**. If not, it is tried again later (see [section 4](#4-how-retries-work)).

LeadDesk sends a notification **only when a lead changes to Qualified from another status**:

- Choosing Qualified for a lead that is **already Qualified** sends nothing.
- If the same change is clicked several times, or arrives from two browser tabs at once, **only one** notification is created.
- If a lead is moved away from Qualified and later qualified again, that is a new qualification and sends a new notification.

---

## 4. How retries work

If the receiving system is down, slow (no answer within **10 seconds**), or replies with an error, the attempt counts as failed. LeadDesk then waits and tries again, **doubling the wait each time**:

| Attempt | When it happens |
| ------: | --------------- |
| 1 | Right after the lead is qualified |
| 2 | About 5 minutes after attempt 1 fails |
| 3 | About 10 minutes after attempt 2 fails |
| 4 | About 20 minutes later |
| 5 | About 40 minutes later |
| 6 | About 1 hour 20 minutes later |
| 7 | About 2 hours 40 minutes later |
| 8 (last) | About 5 hours 20 minutes later |

- Retries are picked up by the **15-minute delivery check**, so each wait can be up to 15 minutes longer than shown.
- All eight attempts together take roughly **10½ to 12½ hours**.
- If **all 8 attempts fail**, the job is marked **failed** and is not tried again automatically. Someone has to look at it (see [section 5](#5-how-to-find-a-failed-webhook)).
- The jobs are kept in the database, so retries **survive restarts and new deployments**. Nothing is lost if the server stops.
- If `WEBHOOK_URL` is missing or invalid, nothing is sent and **no attempts are used up**. Waiting jobs are sent once the setting is fixed.
- Very occasionally the receiving system can get the **same notification twice**, for example if the server stopped just after sending. Each notification has a unique **event ID**, so the receiving system can ignore a repeat.

---

## 5. How to find a failed webhook

Every job has one of four states:

| State | Meaning |
| ----- | ------- |
| `pending` | Waiting to be sent, either for the first time or for its next retry |
| `processing` | Being sent right now |
| `delivered` | The receiving system confirmed it |
| `failed` | All 8 attempts failed; it needs attention |

### See failed jobs

1. Sign in to the LeadDesk dashboard (`/admin`).
2. In the **same browser**, open `https://<your-leaddesk-address>/api/webhook-jobs?status=failed`.

You'll see the failed jobs, newest first. For each one, check:

- `id`: the job's own ID (needed to send it again)
- `leadId`, `payload.name`, `payload.company`: which lead it was about
- `attempts`: how many times it was tried (out of `maxAttempts`)
- `lastAttemptAt`: when it was last tried
- `lastError`: what went wrong

You can also use `?status=pending` to see jobs still waiting for a retry, or leave out `?status=…` to see the most recent jobs of every kind.

### What the error means

| `lastError` looks like | Likely cause |
| ---------------------- | ------------ |
| `HTTP 500 …`, `HTTP 502 …`, `HTTP 503 …` | The receiving system had a problem on its side |
| `HTTP 401 …`, `HTTP 403 …` | The receiving system refused LeadDesk; its access settings need checking |
| `HTTP 404 …` | `WEBHOOK_URL` points to an address that doesn't exist |
| `HTTP 301 …` / `HTTP 302 …` (redirects are not followed) | The address has moved; update `WEBHOOK_URL` to the new one |
| `Timed out after 10 seconds` | The receiving system was too slow to answer |
| `Network error: …` | The receiving system couldn't be reached at all (wrong address, or it is offline) |
| `The last delivery attempt did not finish …` | LeadDesk stopped during the final attempt; usually a one-off |

Failures are also written to the Vercel logs as lines starting with `Webhook lead.qualified delivery failed`.

### Send a failed job again

Fix the cause first (for example, ask the receiving system's owner to bring it back up). Then, while signed in to the dashboard:

1. Open the browser's developer console on the LeadDesk site (press **F12**, then choose the **Console** tab).
2. Paste the following, replacing `JOB_ID` with the job's `id` from the list above, and press Enter:

   ```js
   fetch("/api/webhook-jobs/JOB_ID/retry", { method: "POST" }).then((r) => r.json()).then(console.log)
   ```

The job gets a fresh set of 8 attempts and is sent straight away. Open the failed-jobs list again a minute later to check that it has gone.

---

## 6. What to do if the daily summary fails

1. In the **Vercel dashboard**, open the LeadDesk project and look at the logs for requests to `/api/cron/daily` around 18:30–18:45 IST.
2. Find the status of that request and follow the matching row:

| What you see | Meaning | What to do |
| ------------ | ------- | ---------- |
| `200` and a `Daily lead summary:` line | It worked | Nothing |
| `401` | The secret password didn't match | Check that `CRON_SECRET` is set in Vercel, then redeploy |
| `503` "Scheduled jobs are not configured" | `CRON_SECRET` is missing or too short | Add a valid `CRON_SECRET` in Vercel (see [section 8](#8-required-settings-environment-variables)), then redeploy |
| `500` | Usually the database couldn't be reached | Check that MongoDB Atlas is up and still allows connections from Vercel. Open `/api/health`: it should say `"database": "connected"` |
| No request at all | The schedule didn't start | Check that the latest deployment includes `vercel.json` and that the schedule is listed in the project's Vercel settings |

**Re-running a missed summary:** the summary always covers "yesterday", so it can be repeated on the **same day** without any harm. Whoever holds `CRON_SECRET` can run it from a terminal:

```bash
curl -H "Authorization: Bearer <CRON_SECRET>" https://<your-leaddesk-address>/api/cron/daily
```

**A failed summary never affects leads.** It only reads data; enquiries, the dashboard and notifications keep working as normal.

---

## 7. Who investigates

| Problem | First person to check | Hands over to |
| ------- | --------------------- | ------------- |
| A notification failed with an error from the receiving system (`HTTP 4xx/5xx`, timeout, network error) | The **LeadDesk administrator**: looks at the failed jobs and the error | The **owner of the receiving system** (for example the CRM or integration team), to fix their side. Then the administrator sends the job again |
| Every notification fails, or `WEBHOOK_URL` seems wrong | The **LeadDesk administrator** | The **developer or person who manages the Vercel project**, to correct the setting |
| The daily summary is missing or failed | The **person who manages the Vercel project** | The **LeadDesk developer** if the cause isn't a setting or a database outage |
| The database is unreachable (`500` errors, `/api/health` failing) | The **person who manages MongoDB Atlas** | The **LeadDesk developer** |

LeadDesk has one administrator account and doesn't name specific people. Fill in the names for your team when the app goes live.

---

## 8. Required settings (environment variables)

These are set in Vercel under **Project → Settings → Environment Variables**, never in the code. After changing one, **redeploy** so it takes effect.

| Setting | Required | What it is |
| ------- | -------- | ---------- |
| `WEBHOOK_URL` | Yes, for notifications | The address that receives the `lead.qualified` notifications. Must start with `https://` in production. Without it, notifications wait and are sent once it's set |
| `WEBHOOK_SIGNING_SECRET` | Optional | A random string of at least 32 characters. When set, each notification carries a signature (`X-LeadDesk-Signature`) that the receiving system can use to check it really came from LeadDesk. Share it only with the receiving system's owner |
| `CRON_SECRET` | Yes, for scheduled tasks | A random string of at least 16 characters with no spaces. Vercel sends it automatically with every scheduled request, and LeadDesk refuses scheduled requests without it |

All the existing settings must also be present for these tasks to work, especially the database settings `MONGODB_URI` and `MONGODB_DB_NAME`. The README lists every setting.

To create a random secret, run:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

**Never** put real secret values in documents, chat messages, screenshots or the code repository.

---

## Technical notes (for developers)

- **Schedules.** They are defined in `vercel.json` using Vercel **Schedules**, which is in **Beta** at the time of writing:
  - `daily-lead-summary`: `30 18 * * *` with `timezone: "Asia/Kolkata"`
  - `webhook-deliveries`: `*/15 * * * *` in UTC
- **Legacy Cron Jobs.** If Schedules is unavailable, use legacy Cron Jobs instead: `"crons": [{ "path": "/api/cron/daily", "schedule": "0 13 * * *" }]`. Legacy Cron Jobs always use UTC, and 13:00 UTC is 18:30 IST.
  - On the Hobby plan, legacy Cron Jobs run **once a day at most**, at any time **within the scheduled hour**, so the delivery check can't run every 15 minutes there.
- **Database.** Status changes use a MongoDB transaction, which needs a replica set. MongoDB Atlas clusters are always replica sets.
- **Code.**
  - Delivery logic: `lib/webhooks/`
  - Summary: `lib/reports/daily-summary.ts`
  - Scheduled-request check: `lib/auth/cron.ts`
