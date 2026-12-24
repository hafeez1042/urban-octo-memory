import type { ILogEntry } from "../../../shared/types.ts";
import { Markdown } from "./Markdown";
import { Steps } from "./Steps";

interface IBlock {
  kind: ILogEntry["kind"];
  lines: string[];
}

/** Steps that follow each other become one block, so what Claude says stays readable. */
const toBlocks = (entries: ILogEntry[]) =>
  entries.reduce<IBlock[]>((blocks, { kind, text }) => {
    const last = blocks.at(-1);
    if (kind === "step" && last?.kind === "step") last.lines.push(text);
    else blocks.push({ kind, lines: [text] });
    return blocks;
  }, []);

const Block = ({ kind, lines }: IBlock) => {
  const text = lines.join("\n");
  if (kind === "step") return <Steps steps={lines} />;
  if (kind === "text") return <Markdown>{text}</Markdown>;
  if (kind === "command") return <p className="font-mono text-xs break-words">{text}</p>;
  if (kind === "you") {
    return (
      <p className="w-fit rounded-lg bg-muted px-3 py-2 text-sm break-words whitespace-pre-wrap">{text}</p>
    );
  }
  return (
    <pre className="rounded-md bg-muted p-3 font-mono text-xs break-words whitespace-pre-wrap">{text}</pre>
  );
};

export interface IRunLogProps {
  entries: ILogEntry[];
  isRunning: boolean;
}

export const RunLog = ({ entries, isRunning }: IRunLogProps) => {
  const latest = entries.at(-1);
  return (
    <div className="space-y-3">
      {toBlocks(entries).map((block, index) => (
        <Block key={index} {...block} />
      ))}
      {isRunning && latest?.kind === "step" && (
        <p className="truncate font-mono text-xs text-muted-foreground">{latest.text}</p>
      )}
      {!isRunning && entries.length === 0 && (
        <p className="text-sm text-muted-foreground">Nothing was recorded.</p>
      )}
    </div>
  );
};
