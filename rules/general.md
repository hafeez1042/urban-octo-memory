# General

## Before you write

1. Look for something that already does it: `packages/ui`, `packages/backend`, `ExampleTask`.
2. Know where it goes: see **Structure**. If nothing fits, or a requirement can be read two ways and the
   choice is hard to undo (data model, who may see what, a new dependency, a new top-level folder), **ask one
   short question**. Otherwise decide, do it, and say what you decided in one line.
3. Do only what was asked. Remove what your change makes unused.

## Structure

```
packages/types     contracts (zod), entity types, roles and permissions: shared by API and web
packages/backend   base classes, middleware, errors, context, events, auth
packages/ui        design tokens, shadcn primitives, page patterns
services/core      the API: routes → controllers → services → repositories → models
frontend/web       the web app: features → queries/mutations → services → lib/http
tools/console      the local console (pnpm console), never deployed
scripts            scaffold, create-migration, autobuild, e2e-changed
```

A new package or service is needed only when something is deployed separately or used by two others.

## Code

- One file, one job. Limits enforced by lint: 300 lines per file, 90 per function, complexity 15, depth 3,
  4 parameters. Split by responsibility, not into `utils2.ts`.
- `camelCase` functions and files, `PascalCase` classes and components, `UPPER_SNAKE_CASE` constants,
  `IOrder` interfaces, `OrderStatusEnum` enums. Folders and URLs `kebab-case`, tables and columns `snake_case`.
- Named exports only. Library imports first. Early returns. No magic numbers.
- Comments say **why**, and only when it is not obvious. No commented-out code.
- No `any`, no unexplained `as`, no `eslint-disable` without a reason beside it.
- Add a dependency only when it saves real work and is maintained. `pnpm audit` must stay free of high findings.
