# Testing

A change is done when its tests exist and everything passes:
`pnpm build && pnpm lint && pnpm check-types && pnpm test && pnpm test:e2e`

| What | Where | Runs on |
|---|---|---|
| API behaviour | `services/core/tests/api/<plural>.test.ts` | real SQL, in-memory PostgreSQL (PGlite) |
| Security, **mandatory** per route | `services/core/tests/security/<plural>.security.test.ts` | the same |
| What every entity shares: base classes, errors, log, sign-in, limits | `services/core/tests/shared`, with the test-only `helpers/notes.ts` | the same |
| Web flows | `frontend/web/e2e/<feature>.spec.ts` | built app, API mocked with real envelopes (`fixtures/`) |
| Every page: accessibility, overflow, dark mode | `frontend/web/e2e/layout.spec.ts` | the same |
| Web hooks, services, sign-in; UI kit | `frontend/web/tests`, `packages/ui/tests` | vitest, jsdom |
| Lint rules, scaffold, autobuild | `scripts/tests` | throwaway copies of the repository |
| Console | `tools/console/tests`, `tools/console/e2e` | the real server, with a fake Claude and Azure DevOps |

No Docker or database needed. For a real server set `TEST_DATABASE_URL` (`pnpm test:db:up` starts one).

- **API:** success, each invalid field, 404, partial update keeps other fields, pagination, soft delete, and each
  business rule with its event.
- **Security:** no token 401; missing permission 403 on every write; another person's record 404 on read, update,
  delete and as a linked id; list, search, filters, `expand` and total show only their own; system fields refused;
  injection refused.
  Check the data is absent, not only the status. Never mock the check you are testing.
- **Web:** happy path, empty, 422 under the field, 403, 500 with retry, and what each role does not see.
  Select by role and label. No `waitForTimeout`, no CSS selectors. Import `test` from `fixtures/test.ts`: it fails on
  errors in the browser. Tag what must also work on a phone with `@phone`.

A failing test means the code is wrong until proven otherwise. Never skip, loosen or delete one to get green; if
the test itself was wrong, fix it and say so.
