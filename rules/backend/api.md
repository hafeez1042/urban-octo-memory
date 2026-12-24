# API

- `/api/v1/<plural-kebab>`. `GET` list and one, `POST` create, `PATCH` change some fields, `DELETE` soft delete.
- Every response is `IAPIV1Response`; `BaseController` and the error handler build it.

| Situation | Status | `code` |
|---|---|---|
| Read, update, delete / create | 200 / 201 | |
| Malformed request | 400 | `bad_request` |
| Not signed in | 401 | `not_authorized` |
| Permission missing | 403 | `forbidden` |
| Missing, or outside the person's scope | 404 | `not_found` |
| Conflict with existing data | 409 | `conflict` |
| Fields or query not valid | 422 | `validation_failed` |
| Too many requests | 429 | `rate_limited` |
| Our fault / dependency down | 500 / 503 | `internal_error` / `database_unavailable` |

## Contracts

Request schemas live in `packages/types/src/contracts` and are used by both the API route and the web form.

- `.strict()` always. Every string has a maximum length. Messages are written for people: "Enter a title".
- Build the update schema from the bare fields, **not** `create.partial()`: defaults would overwrite data.
- Never accept `id`, `created_by`, timestamps, roles or computed values from a client.
- Changing or removing a field breaks existing clients; add instead, or ask.

## Lists

One JSON parameter: `?query={"q":"…","filter":{"status":{"in":["open"]}},"orderBy":"created_at","order":"dsc","limit":20}`.
Fields and operators: `packages/types/src/contracts/common.ts`.
