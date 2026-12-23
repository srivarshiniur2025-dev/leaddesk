# Part X1 — SOP-07

Send exactly one team-channel message at 18:30. Fill in actual work, blockers and hours before sending; do not invent them. If a blocker exceeds four hours, tag the backup person, not the founder.

`Done: <max 3 actual items> | Blocked: <item or none> | Next: <first task tomorrow> | Hours: <actual number>`

Pending candidate confirmation of actual hours, blockers and completed work. This template is not a submitted EOD report.

# Part X2 — Automation proposal: daily lead review

1. Trigger: every day at 18:30 IST, a scheduler calls the protected daily summary endpoint.
2. Fetch yesterday's leads from MongoDB and aggregate by status and budget.
3. Validate that both breakdown totals equal the total lead count.
4. Record the run outcome and summary; proposed extension sends aggregate-only results to the team channel.
5. A sales lead reviews counts, checks unexpected zero totals and assigns follow-up work.
6. Detect non-2xx responses, missing runs by 19:00 IST or inconsistent totals; notify the backup operator. Retry transient failures with backoff and use the date parameter to rerun missed days.
7. Human checks: verify unusual totals, confirm retries and approve any changes to lead ownership.

Tools: Vercel scheduler (or authenticated external scheduler), Next.js, MongoDB, operations dashboard, proposed team-channel integration and independent monitoring. Team notifications and independent monitoring are proposed, not implemented.

```mermaid
flowchart TD
 A[Daily 18:30 IST] --> B[Fetch protected summary]
 B --> C{Valid response and totals?}
 C -->|Yes| D[Record and send aggregate report]
 D --> E[Human review and follow-up]
 C -->|No| F[Alert backup operator]
 F --> G[Retry or rerun missed date]
 G --> B
```

# Part X3

See OPERATIONS.md for the implemented webhook outbox, retry worker, protected daily summary and recovery instructions. Production execution still requires verification.
