const DEFAULT_WAIT_MS = 30 * 60_000;
const OVERLOADED_WAIT_MS = 3 * 60_000;
/** The reset is given rounded; going back too early only hits the limit again. */
const MARGIN_MS = 60_000;

const OVERLOADED = /overloaded|\b529\b/i;
const LIMIT =
  /(?:usage|session|weekly|hour|hit your)\b.{0,20}\blimit|out of (?:extra )?usage|rate.?limit|quota|\b429\b/i;
const EPOCH = /limit reached\|(\d{10})/i;
const CLOCK = /resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i;

const nextClockTime = ([, hour = "", minute = "0", half]: RegExpExecArray, now: Date) => {
  const hours = half ? (Number(hour) % 12) + (half.toLowerCase() === "pm" ? 12 : 0) : Number(hour);
  const time = new Date(now);
  time.setHours(hours, Number(minute), 0, 0);
  if (time <= now) time.setDate(time.getDate() + 1);
  return time.getTime();
};

/** When Claude can work again, if this error is about a usage limit. Call it only for a failed run. */
export const limitEndsAt = (error: string, now = new Date()): Date | null => {
  if (OVERLOADED.test(error)) return new Date(now.getTime() + OVERLOADED_WAIT_MS);
  if (!LIMIT.test(error)) return null;
  const epoch = EPOCH.exec(error)?.[1];
  if (epoch) return new Date(Number(epoch) * 1000 + MARGIN_MS);
  const clock = CLOCK.exec(error);
  return new Date(clock ? nextClockTime(clock, now) + MARGIN_MS : now.getTime() + DEFAULT_WAIT_MS);
};
