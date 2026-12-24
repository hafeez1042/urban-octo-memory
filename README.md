# Application template

Express API, React web app and PostgreSQL in one repository, set up to be built with Claude Code.
`CLAUDE.md` and `rules/` hold the standards.

## Start

Needs Node 22.18+ and pnpm 9.

```sh
pnpm install
cp services/core/.env.example services/core/.env
docker compose up -d postgres     # or put your own PostgreSQL in services/core/.env
pnpm build && pnpm db:migrate
pnpm dev                          # http://localhost:3021
```

Everything in Docker instead: `docker compose up --build`, then http://localhost:8080.

New entity with API, screens and tests: `pnpm scaffold Order` (`--cursor` for very large tables).

## Check

```sh
pnpm build && pnpm lint && pnpm check-types && pnpm test && pnpm test:e2e
```

No database or Docker needed.

## Console

```sh
pnpm console                      # http://localhost:4400, or the next free port
```

Runs on this computer only and uses your own `claude` command.

- **Tasks:** describe the work. Each task gets its own folder and branch, runs through Build → Review → Test → Fix, and
  several run at once. Tasks that need an answer are on top. Finished work is committed to the task's branch.
  When Claude's usage limit is reached, tasks wait and go on by themselves.
- **Chats:** every Claude chat of this project; read, continue or start one. They work in this folder, on the branch
  you have checked out.
- **Settings:** Azure DevOps, MCP servers, how many tasks run at once, and the test commands.

Azure DevOps: create a personal access token with *Code (read and write)* and *Work items (read)*, enter it in
Settings, then push your main branch from there. After that, tasks can start from work items and end in pull requests.
The token is stored in `.pm/console/`, which git ignores. `azure-pipelines.yml` runs the checks there: create a pipeline
from it, and for pull requests add it to the branch policies of `main` as build validation.

Whole project at once: put the plan, database schema and UI reference in `docs/` and run `pnpm autobuild`.

## Before production

- `api` image: `AUTH_MODE=entra`, `ENTRA_TENANT_ID`, `ENTRA_AUDIENCE`, `DATABASE_URL`, `DATABASE_SSL=true`, `CORS_ORIGIN`,
  and `TRUST_PROXY_HOPS`: how many proxies are in front of it, nginx included.
- `migrate` image: run it with the same settings before each new version.
- `web` image: build arguments `VITE_ENTRA_TENANT_ID`, `VITE_ENTRA_CLIENT_ID`, `VITE_ENTRA_SCOPE`; at run time `API_URL`,
  such as `https://api.example.com`, without a slash at the end.
- Entra: register the address of the web app as a redirect URI of type *Single-page application*, and create the app
  roles `admin`, `member` and `viewer`. People without a role can only read.
