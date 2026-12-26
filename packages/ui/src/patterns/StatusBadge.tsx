import type { ReactNode } from "react";
import { cn } from "../lib/utils";

const TONES = {
  neutral: "bg-muted-foreground",
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
} as const;

export type IStatusTone = keyof typeof TONES;

export interface IStatusBadgeProps {
  tone: IStatusTone;
  children: ReactNode;
}

/** The dot repeats what the text says; status is never colour alone. */
export const StatusBadge = ({ tone, children }: IStatusBadgeProps) => (
  <span className="inline-flex items-center gap-2 text-sm whitespace-nowrap">
    <span aria-hidden className={cn("size-2 shrink-0 rounded-full", TONES[tone])} />
    {children}
  </span>
);
