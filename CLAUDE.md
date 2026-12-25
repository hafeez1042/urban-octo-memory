# CLAUDE.md

Template for all projects: Express API, React web app, PostgreSQL, shared types and UI, in a Turborepo.

## How to work with me

- Answer short and simple. No long explanations.
- Sure about it → do it. Not sure and it is hard to undo → ask one short question.
- Do what was asked, nothing extra. Look for existing code first.
- If `docs/` has requirements for the feature, read that part first.

## Read before you change

| Changing | Read |
|---|---|
| anything | `rules/general.md` |
| **any screen** | `rules/frontend/ui-ux.md`, `rules/frontend/code.md` |
| API code | `rules/backend/layers.md`, `rules/backend/api.md` |
| tables, queries, lists | `rules/backend/data.md` (offset or cursor pagination) |
| routes, auth, input, files, secrets | `rules/backend/security.md` |
| tests | `rules/testing.md` |

## Commands

```bash
pnpm dev                       # API on 3000, web on 3021, console on 4400
pnpm scaffold Order            # new entity: API, screens, tests (--cursor for very large tables)
pnpm db:migrate
pnpm build && pnpm lint && pnpm check-types && pnpm test && pnpm test:e2e
pnpm console                   # only the console: tasks, chats, Azure DevOps, MCP
pnpm autobuild                 # builds a whole plan from docs/, unattended
```

After changing `packages/types` or `packages/backend`, run `pnpm build`.

## New entity

1. `pnpm scaffold Order`
2. Change the starter fields in: type, contract, model, migration, form, table, tests.
3. Set `getScope()`: who sees which rows. Set the roles in `packages/types/src/schema/user.ts`.
4. Add business rules in the service, with tests.
5. Migrate, run all checks, look at the screens.

`ExampleTask` is the reference. Delete it when the project has its own first entity; the scaffold still finds it in git.

## Never

- Skip a layer, or call the database outside a repository
- Add a route without a permission, a strict schema and security tests
- Return rows without scope, or a list without a limit
- Accept `id`, `created_by`, roles or timestamps from a client
- Change a table without a migration, call `sequelize.sync()`, or hard-delete records
- Read `process.env` outside `config/env.ts`, or commit a secret
- Call `fetch` outside `lib/http.ts`, use a literal colour, or add another UI library
- Add a side bar, extra button or explanatory text that was not asked for
- Write a file over 300 lines
- Skip, loosen or delete a test to get green, or say "done" without running the checks

If `graphify-out/` exists, read `graphify-out/GRAPH_REPORT.md` before answering architecture questions.
