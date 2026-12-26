---
name: security-check
description: Use when adding or changing a route, permission, query, contract, file upload, outgoing call, secret, dependency or config in this repo, before merging, and when asked whether something is secure. Checks the change against the OWASP Top 10 (2025) and this repo's rules.
---

# Security check

Read `rules/backend/security.md`, then go through the diff (`git diff main...` plus uncommitted and new files).
Follow each input from the request to where it is used. Skip a row only when the change cannot touch it.

| OWASP 2025 | Check here |
|---|---|
| A01 Broken access control, SSRF | Route has a permission. `getScope()` is right for list, count, update, delete, search, `expand` and export. IDs of others give 404, also inside a body. No fetch of a user's URL. |
| A02 Security misconfiguration | No new open CORS, port, header or debug switch. Production refuses development settings. |
| A03 Software supply chain | New dependency needed, maintained, spelled right, in the lockfile. `pnpm audit --audit-level high` is clean. |
| A04 Cryptographic failures | No own cryptography. No secret in code, logs, URL or `VITE_*`. Tokens are not stored elsewhere. |
| A05 Injection | Strict schema on body, params and query. No input in raw SQL, shell, paths or HTML. |
| A06 Insecure design | What if it is called twice, out of order, a thousand times, or with someone else's data? Limits exist. |
| A07 Authentication failures | Sits below `authenticateRequest`. No second way to sign in. |
| A08 Integrity failures | Client cannot set system fields, roles or prices. Webhooks verify a signature and ignore repeats. |
| A09 Logging and alerting | State change is audited. Log has no token, body or personal data. |
| A10 Exceptional conditions | Failure refuses instead of allowing. Several writes are in one transaction. Client sees no internals. |

Then make sure the tests in `rules/testing.md` (Security) exist, and run
`pnpm --filter @services/core test`.

Report only real problems: **file:line, how it could be abused, the fix**, worst first. Fix them if you are the one
making the change. Nothing found → say so in one line, with what you checked.
