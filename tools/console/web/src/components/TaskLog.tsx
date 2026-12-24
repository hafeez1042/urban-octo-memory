import { useEffect, useRef } from "react";
import type { ILogEntry } from "../../../shared/types.ts";
import { STAGE_LABEL } from "./taskStatus";

const KIND_CLASS: Record<ILogEntry["kind"], string> = {
  text: "text-sm whitespace-pre-wrap",
  tool: "truncate font-mono text-xs text-muted-foreground",
  output: "font-mono text-xs whitespace-pre-wrap text-muted-foreground",
};
const NEAR_END = 80;

/** Follows new lines, unless the person scrolled up to read. */
export const TaskLog = ({ log }: { log: ILogEntry[] }) => {
  const list = useRef<HTMLOListElement>(null);
  const isFollowing = useRef(true);

  useEffect(() => {
    if (list.current && isFollowing.current) list.current.scrollTop = list.current.scrollHeight;
  }, [log.length]);

  const onScroll = () => {
    const { current: element } = list;
    if (!element) return;
    isFollowing.current = element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_END;
  };

  return (
    <ol
      ref={list}
      onScroll={onScroll}
      // Keyboard users need focus to scroll it.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      aria-label="Activity"
      className="max-h-[60vh] space-y-3 overflow-y-auto rounded-lg border p-4"
    >
      {log.map((entry, index) => (
        <li key={index} className="min-w-0">
          {entry.stage !== log[index - 1]?.stage && (
            <h3 className="mb-2 text-sm font-semibold">{STAGE_LABEL[entry.stage]}</h3>
          )}
          <p className={`break-words ${KIND_CLASS[entry.kind]}`}>{entry.text}</p>
        </li>
      ))}
    </ol>
  );
};
