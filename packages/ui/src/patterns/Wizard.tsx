import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CheckIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "../primitives/button";

export interface IWizardStep {
  title: string;
  content: ReactNode;
  /** Return false to stay on the step; the step shows its own field errors. */
  validate?: () => boolean | Promise<boolean>;
}

export interface IWizardProps {
  steps: IWizardStep[];
  finishLabel: string;
  pendingLabel: string;
  isPending: boolean;
  onFinish: () => void;
  onCancel: () => void;
}

interface IStepTabsProps {
  steps: IWizardStep[];
  current: number;
  onSelect: (index: number) => void;
}

const StepTabs = ({ steps, current, onSelect }: IStepTabsProps) => (
  <nav aria-label="Steps">
    <ol className="flex gap-2">
      {steps.map((step, index) => {
        const isDone = index < current;
        return (
          <li key={step.title} className="min-w-0 flex-1">
            <button
              type="button"
              disabled={!isDone}
              aria-current={index === current ? "step" : undefined}
              onClick={() => onSelect(index)}
              className={cn(
                "flex w-full items-center gap-2 border-t-2 pt-2 text-left text-sm text-muted-foreground",
                index <= current && "border-primary",
                index === current && "font-medium text-foreground",
                isDone && "hover:text-foreground",
              )}
            >
              <span aria-hidden className="tabular-nums">
                {isDone ? <CheckIcon className="size-4" /> : index + 1}
              </span>
              <span className="truncate max-sm:sr-only">{step.title}</span>
            </button>
          </li>
        );
      })}
    </ol>
  </nav>
);

/**
 * Steps across the top, Back and Next at the bottom, always in the same place.
 * Finished steps can be reopened; later ones unlock only through Next.
 */
export const Wizard = (props: IWizardProps) => {
  const { steps, onCancel, onFinish, isPending } = props;
  const [current, setCurrent] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const hasMoved = useRef(false);
  const isChecking = useRef(false);
  const step = steps[current];
  const isLast = current === steps.length - 1;

  useEffect(() => {
    if (!hasMoved.current) return;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [current]);

  if (!step) return null;

  const goTo = (index: number) => {
    if (isPending || isChecking.current) return;
    hasMoved.current = true;
    setCurrent(index);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isChecking.current) return;
    isChecking.current = true;
    try {
      if (step.validate && !(await step.validate())) return;
    } finally {
      isChecking.current = false;
    }
    if (isLast) onFinish();
    else goTo(current + 1);
  };

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="mx-auto max-w-2xl space-y-8">
      <StepTabs steps={steps} current={current} onSelect={goTo} />
      <section key={current} className="min-h-64 space-y-6">
        <h2 ref={heading} tabIndex={-1} className="text-lg font-medium outline-none">
          {step.title}
        </h2>
        {step.content}
      </section>
      <div className="flex justify-between gap-2 border-t pt-4">
        {current === 0 ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <Button type="button" variant="outline" disabled={isPending} onClick={() => goTo(current - 1)}>
            Back
          </Button>
        )}
        <Button
          type="submit"
          disabled={isPending}
          // The second click of a double-click on Next would press the button of the next step.
          onClick={(event) => event.detail > 1 && event.preventDefault()}
        >
          {isLast ? (isPending ? props.pendingLabel : props.finishLabel) : "Next"}
        </Button>
      </div>
    </form>
  );
};
