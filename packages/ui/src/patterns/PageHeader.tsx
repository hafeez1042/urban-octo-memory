import { useEffect, type ReactNode } from "react";
import { ArrowLeftIcon } from "lucide-react";
import { Link } from "react-router";

export interface IPageHeaderProps {
  title: string;
  /** Sub-pages only: where "back" goes. */
  back?: { to: string; label: string };
  /** The single primary action of the page. */
  action?: ReactNode;
}

export const PageHeader = ({ title, back, action }: IPageHeaderProps) => {
  useEffect(() => {
    document.title = title;
  }, [title]);

  return (
    <div className="mb-6 space-y-2">
      {back && (
        <Link
          to={back.to}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-4" />
          {back.label}
        </Link>
      )}
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-4 sm:flex-nowrap">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{title}</h1>
        {action}
      </div>
    </div>
  );
};
