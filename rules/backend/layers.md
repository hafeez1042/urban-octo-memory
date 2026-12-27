# Backend layers

`routes → controllers → services → repositories → models`. Never skip one; lint blocks it.

| Layer | Does | Never |
|---|---|---|
| `routes/*.routes.ts` | path, permission, validation, handler | logic |
| `controllers/*.controller.ts` | calls one service method | `try/catch`, building responses by hand |
| `services/*.service.ts` | business rules, transactions, events | `req`, `res`, Sequelize |
| `repositories/*.repository.ts` | all queries, scope, search, pagination mode | business rules |
| `models/*.model.ts` | columns | calling other layers |

- Extend `BaseController`, `BaseServices`, `BaseRepository`. Export the class and one instance.
- Override a base method only when its behaviour really differs, and call `super`.
- Work on another entity goes service → service.
- Throw the errors in `@repo/backend/lib/errors`; the error handler turns them into responses.
- Import `@repo/types/lib/**` and `@repo/backend/lib/**`, the compiled output.
- `app.ts` builds the app and the order of its middleware matters. `server.ts` starts and stops it.

Start every entity with `pnpm scaffold Order` (add `--cursor` for very large tables). It copies the working
`ExampleTask`: API, screens and tests. Then change the fields.

## Transactions and events

```ts
complete(id: string) {
  return this.runInTransaction(async () => {
    const item = await this.update(id, { status: OrderStatusEnum.COMPLETED });
    this.publish("completed", { id, item });
    return item;
  });
}
```

- More than one write → `runInTransaction`. Repositories join it by themselves.
- No HTTP call, email or webhook inside a transaction.
- Events are dotted and past tense: `order.completed`. `created`, `updated` and `deleted` are automatic. Every event
  gets its audit log entry, in the same transaction. After a commit, `eventBus.subscribe` handlers run.
- Background jobs open `requestContext.run({ … })` first, so writes have an actor.

## Logging

Requests with their status, refused sign-ins and permissions, every event, errors and crashes are logged for you, to the
terminal and to `logs/`. In your own code, use `logger` from `@repo/backend/lib/helpers/logger`:

- `info` for what a request does not show: a job started and ended, a file was imported, an email was sent, with ids and counts.
- `warn` for what went wrong and was handled: a retry, a fallback, a slow or refusing outside service.
- `error` with `{ error }` for what somebody has to look at. Never catch an error without logging it or throwing it on.
- A change of data is logged through its event, so publish one for every business action.
- A fixed message and the details as fields: `logger.info("Orders imported", { count })`. Never a body, token or name.
