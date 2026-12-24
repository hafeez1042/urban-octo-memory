# Data

## Migrations

- `services/core/migrations/<timestamp>-<verb>-<table>.cjs`, created by the scaffold or
  `pnpm --filter @services/core migration:create add-status-to-orders`.
- Use `helpers/baseColumns.cjs`: UUID id, audit columns, soft delete.
- Type, contract, model and migration change together.
- `down` really reverses `up`. Never edit a merged migration. Never call `sequelize.sync()`.
- Index what you filter and sort by. Unique indexes on soft-deleted tables are partial: `WHERE deleted_at IS NULL`.
- On large tables: add the column nullable, backfill in a second migration, then require it.

## Repositories

- `getScope()` is mandatory. It returns the condition for rows this person may see, and applies to every read,
  count, update and delete. Return `undefined` only when the permission really covers everything, and say why.
- Never filter by scope after the query: totals would leak.
- `getRelated()` names the repositories of related records (`{ customer: customerRepository }`), so `expand` follows
  their scope too.
- `getSearchQuery(text)` says what `q` searches.
- Clients can filter and sort only by model columns, with values of the column's type (422 otherwise). Raw SQL uses
  replacements, never string building.
- Records are soft-deleted. Audit logs cannot be changed by anyone.

## Pagination: choose one per entity

| | **Offset** (default) | **Cursor** |
|---|---|---|
| Use for | normal lists people browse: orders, users, products | very large or fast-growing data: logs, messages, events, sync feeds |
| Gives | page numbers, total, sorting | steady speed, no skipped or repeated rows |
| Cannot | stay fast at great depth | total, page numbers, custom sorting |
| Repository | nothing to do | `protected override readonly pagination = "cursor"` |
| Web | `useListQuery` + `Pager` | `useCursorQuery` + `LoadMore` |
| Example | `ExampleTask` | `AuditLog` |

Expect under about 100,000 rows in one person's view → offset. Using the wrong one returns 422. Every list has a
limit: 50 by default, 200 at most.
