/** What Claude did, folded away: it matters only when something looks wrong. */
export const Steps = ({ steps }: { steps: string[] }) =>
  steps.length > 0 && (
    <details className="text-xs text-muted-foreground">
      <summary className="w-fit cursor-pointer hover:text-foreground">
        {steps.length} {steps.length === 1 ? "step" : "steps"}
      </summary>
      <ul className="mt-2 space-y-1 border-l pl-3 font-mono">
        {steps.map((step, index) => (
          <li key={index} className="truncate">
            {step}
          </li>
        ))}
      </ul>
    </details>
  );
