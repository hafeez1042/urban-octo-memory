import type { ReactNode } from "react";
import { Button } from "../primitives/button";
import { Skeleton } from "../primitives/skeleton";

const SKELETON_ROWS = 5;

export interface IMessageProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export const Message = ({ title, description, action }: IMessageProps) => (
  <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-16 text-center">
    <p className="font-medium wrap-anywhere">{title}</p>
    {description && <p className="max-w-sm text-sm text-muted-foreground wrap-anywhere">{description}</p>}
    {action && <div className="mt-2">{action}</div>}
  </div>
);

export interface IDataStateProps {
  isLoading: boolean;
  error?: { message: string } | null;
  onRetry?: () => void;
  isEmpty?: boolean;
  empty?: IMessageProps;
  children: ReactNode;
}

/** Every data view goes through this, so loading, error and empty are never forgotten. */
export const DataState = ({ isLoading, error, onRetry, isEmpty, empty, children }: IDataStateProps) => {
  if (isLoading) {
    return (
      <div role="status" aria-label="Loading" className="space-y-3">
        {Array.from({ length: SKELETON_ROWS }, (_, row) => (
          <Skeleton key={row} className="h-11 w-full" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert">
        <Message
          title="This didn’t load"
          description={error.message}
          action={
            onRetry && (
              <Button variant="outline" onClick={onRetry}>
                Try again
              </Button>
            )
          }
        />
      </div>
    );
  }
  if (isEmpty && empty) return <Message {...empty} />;
  return children;
};
