import type { IStageRun } from "../../../shared/types.ts";

const time = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const day = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const dayAndYear = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
const DAY_MS = 24 * 60 * 60_000;

/** As short as it can be: the time today, the day this year, otherwise with the year. */
export const formatWhen = (value: string, now = new Date()) => {
  const date = new Date(value);
  if (date.toDateString() === now.toDateString()) return time.format(date);
  return (date.getFullYear() === now.getFullYear() ? day : dayAndYear).format(date);
};

/** For something still to come: the time says enough, unless it is more than a day away. */
export const formatUntil = (value: string, now = new Date()) => {
  const date = new Date(value);
  const isSoon = date.getTime() - now.getTime() < DAY_MS;
  return isSoon ? time.format(date) : `${day.format(date)}, ${time.format(date)}`;
};

export const formatDuration = ({ startedAt, finishedAt = startedAt }: IStageRun) => {
  const seconds = Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 1000);
  return seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
};
