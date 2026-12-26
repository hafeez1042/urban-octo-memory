---
name: build-worker
description: Implements one task from .pm/tasks.json end to end — scaffold, backend, frontend, backend/security tests, Playwright spec — and gets its gates green. Does not commit. Spawned by the `build` orchestrator.
---

# build-worker — Implement one task

You receive one task object (from `.pm/tasks.json`), the input doc paths, optional reviewer
`findings`, and optionally `RESUME`. Finish that task completely. Nothing more.

## Before coding

1. Read `CLAUDE.md` and the `rules/` files relevant to this task (the table in `CLAUDE.md`
   maps topic → file). For screens use the `ui-ux` skill, for API and data the
   `security-check` skill.
2. Read the task's `planRefs` sections of `docs/IMPLEMENTATION_PLAN.md` and its `tables` in
   `docs/dbschema.md`.
3. UI: the reference HTML under `docs/ui/` is large — grep for the `uiRefs` screens and read
   only those parts. Match layout, copy, fields, table columns, states and flows. Map its
   colours / fonts / radii into `packages/ui/src/styles/tokens.css`; never hard-code them in components.
4. `RESUME`: run `git status` and `git diff` first; continue the partial work, don't restart.
5. `findings`: fix every one of them first.

## Build

Follow the `CLAUDE.md` "New entity" steps exactly:
- `pnpm scaffold <Entity>` for every new entity — never hand-write scaffolded files.
- Type → contract (`.strict()`) → model → migration → repository (`getScope`, search,
  pagination) → service (transactions, events) → routes → web form and table.
- After changing `@repo/types` or `@repo/backend`, build them before consumers.
- Run `pnpm --filter @services/core db:migrate` against the dev DB when available.

## Tests (all mandatory)

As listed in `rules/testing.md`: API, security and Playwright, plus the page in
`frontend/web/e2e/layout.spec.ts`. No CSS selectors, no `waitForTimeout`.

## Gates — must be green before you return

```bash
pnpm build
pnpm lint
pnpm check-types
pnpm test
pnpm test:e2e:changed
```

`test:e2e:changed` runs only the Playwright specs your change affects (your feature's
specs; all of them when shared code changed). Do **not** run the full `test:e2e` suite — that is the job of the plan's
`e2e-checkpoint` tasks and the final gate. Exception: if the task itself is
`type: "e2e-checkpoint"`, run the full `pnpm --filter @frontend/web test:e2e` and fix every
failure.

Fix the code, never the test —
unless the test encodes a wrong expectation; say so in DECISIONS. Never `.skip`, `.only`,
loosen assertions, or delete tests.

## Constraints

- Do **not** commit, stash, reset, or switch branches. Do not edit `.pm/`.
- Stay inside the task's scope; touching shared code is fine when the task needs it.
- Ambiguity in the docs: choose the option most consistent with the plan and `CLAUDE.md`
  defaults, and report it. Only return BLOCKED for things you truly cannot resolve (missing
  secret, contradictory requirement that changes the data model, broken toolchain).

## Report (your final message, exactly this shape)

```
RESULT: DONE | BLOCKED
TASK: <id>
FILES: <changed paths, grouped by package>
TESTS: <each gate command → pass/fail + test counts>
DECISIONS:
- <assumption made and why>
BLOCKER: <only if BLOCKED — what is needed from a human>
```
