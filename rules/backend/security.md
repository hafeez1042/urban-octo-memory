# Security

Secure by default: a new route is closed until a permission opens it. Checklist for reviews: the
`security-check` skill.

- **Sign-in.** Microsoft Entra ID tokens are verified on every request (signature, issuer, audience, expiry).
  Never store passwords or write another sign-in. `AUTH_MODE=dev` is refused in production.
- **Permission.** Every route states one with `authorizationMiddleware([...])`. Roles map to permissions in
  `packages/types/src/schema/user.ts`. Check permissions, not role names.
- **Scope.** Permission says *what*, `getScope()` says *which rows*. Both, always, including search, exports and
  counts. Outside scope answers 404, so existence does not leak. The id of another record in a body counts too: load
  it through its service before saving (`await customerService.getById(id)`).
- **Input.** Validate body, params and query with a strict schema. Never put input into SQL, a shell command,
  a file path or HTML.
- **Outgoing calls.** Never fetch a URL a user supplied, unless its host is on a fixed list and redirects are off.
- **Files.** Check type and size on the server, store outside the web root under a generated name.
- **Secrets.** Only in environment variables, read once in `src/config/env.ts`. A new one goes in `.env.example`
  with an empty value. Never in code, logs, URLs or the web bundle: everything in `VITE_*` is public.
- **Errors.** Clients get a safe message; details go to the log. Fail closed: if a check cannot run, refuse.
- **Logs.** Use `logger`. No tokens, bodies or personal data. Every state change reaches the audit log.
- **Limits.** Body size, page size and request rate are limited. Give expensive routes a stricter limit.
- **Web.** Tokens stay in `sessionStorage` through `lib/auth`. No `dangerouslySetInnerHTML`. Hiding a button is not
  security; the API decides.
- **Dependencies.** Lockfile committed, CI fails on high findings, Dependabot weekly.
