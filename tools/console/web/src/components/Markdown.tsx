import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

const Heading: Components["h1"] = ({ children }) => <p className="font-semibold">{children}</p>;

const COMPONENTS: Components = {
  // The page has its own headings; those inside an answer must not disturb its outline.
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  h5: Heading,
  h6: Heading,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children, start }) => (
    <ol start={start} className="list-decimal space-y-1 pl-5">
      {children}
    </ol>
  ),
  code: ({ children }) => (
    <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-xs">{children}</code>
  ),
  pre: ({ children }) => (
    // Keyboard users need focus to scroll it.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <pre tabIndex={0} className="overflow-x-auto rounded-md bg-muted p-3 text-xs [&_code]:p-0">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="text-left [&_td]:border-t [&_td]:py-1.5 [&_td]:pr-4 [&_th]:py-1.5 [&_th]:pr-4 [&_th]:font-medium">
        {children}
      </table>
    </div>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 pl-3 text-muted-foreground">{children}</blockquote>
  ),
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-4">
      {children}
    </a>
  ),
  input: ({ checked }) => (checked ? "☑ " : "☐ "),
};

/** Claude's text. HTML in it stays text, and images are left out: loading one would call another website. */
export const Markdown = ({ children }: { children: string }) => (
  <div className="space-y-3 text-sm leading-relaxed break-words">
    <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]} components={COMPONENTS}>
      {children}
    </ReactMarkdown>
  </div>
);
