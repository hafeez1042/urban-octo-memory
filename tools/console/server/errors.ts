/** A problem the person can act on; its message is shown as is. */
export class UserError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Claude cannot continue without an answer. */
export class Question extends UserError {}

/** Claude refuses work until then; the task simply waits. */
export class UsageLimit extends UserError {
  readonly until: Date;

  constructor(message: string, until: Date) {
    super(message, 429);
    this.until = until;
  }
}
