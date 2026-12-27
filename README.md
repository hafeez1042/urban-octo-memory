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
pnpm dev                          # http://localhost:3021, and the console on http://localhost:4400
```

Everything in Docker instead: `docker compose up --build`, then http://localhost:8080.

Several projects at once: give each its own ports in `services/core/.env`, `PORT` for the API and `CORS_ORIGIN` for the
web app. For the database, change `127.0.0.1:5432` in `docker-compose.yml` and the port in `DATABASE_URL`.

New entity with API, screens and tests: `pnpm scaffold Order` (`--cursor` for very large tables).

## Logs

The API writes to the terminal and to `logs/`, one file a day, with `pnpm dev` as well as in Docker. Files are deleted
after 90 days: change `LOG_KEEP_DAYS` in `services/core/.env`, or in `docker-compose.yml` for Docker.

| File | Holds |
|---|---|
| `app-<day>.log` | everything the API does: requests, refused sign-ins, changes, warnings, errors, start and stop |
| `error-<day>.log` | only the errors, with their cause |
| `audit-<day>.log` | who changed what, also in the table `audit_logs` |
| `web-`, `postgres-`, `migrate-<day>.log` | the web server, the database and its migrations, in Docker only |

Lines of one request have the same `requestId`. Its response has it too, as `X-Request-Id`.

## Check

```sh
pnpm build && pnpm lint && pnpm check-types && pnpm test && pnpm test:e2e
```

No database or Docker needed.

## Console

`pnpm dev` starts it together with the app, `pnpm console` alone. It is for this computer only, and takes the next free
port when 4400 is in use. For a fixed port, add `--port 4410` after `github:hafeez1042/pm-console` in `package.json`.

1. New task: write down what you want, and discuss it with Claude if you like. It waits in the backlog.
2. Add it to the queue: it is built, reviewed, tested and merged into the branch you are on.
3. When it has a migration, run `pnpm db:migrate` before you try it.

A whole project at once: put the plan, database schema and UI reference in `docs/` and choose New plan, or run
`pnpm autobuild` in a terminal. Both use the task list in `.pm/`.

The console is a package of its own, [pm-console](https://github.com/hafeez1042/pm-console), and every start takes its
newest version. That repository is private: git must be signed in to GitHub with an account that can read it. Without
it, `pnpm dev` starts the app alone.

`azure-pipelines.yml` runs the checks in Azure DevOps: create a pipeline from it, and for pull requests add it to the
branch policies of `main` as build validation.

## Before production

- `api` image: `AUTH_MODE=entra`, `ENTRA_TENANT_ID`, `ENTRA_AUDIENCE`, `DATABASE_URL`, `DATABASE_SSL=true`, `CORS_ORIGIN`,
  and `TRUST_PROXY_HOPS`: how many proxies are in front of it, nginx included.
- `migrate` image: run it with the same settings before each new version.
- `web` image: build arguments `VITE_ENTRA_TENANT_ID`, `VITE_ENTRA_CLIENT_ID`, `VITE_ENTRA_SCOPE`; at run time `API_URL`,
  such as `https://api.example.com`, without a slash at the end.
- Entra: register the address of the web app as a redirect URI of type *Single-page application*, and create the app
  roles `admin`, `member` and `viewer`. People without a role can only read.
