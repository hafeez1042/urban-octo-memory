import { useEffect, useRef, type ReactNode } from "react";
import { ArrowLeftIcon } from "lucide-react";
import { Link, useLocation, useNavigationType } from "react-router";

/** Following a link starts at the top of the new page, also for a screen reader. Back stays where it was. */
const useStartOfPage = () => {
  const heading = useRef<HTMLHeadingElement>(null);
  const { pathname } = useLocation();
  const isLink = useNavigationType() !== "POP";
  useEffect(() => {
    if (!isLink) return;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
    // Only for a new page: searching or paging on this one changes the address too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return heading;
};

export interface IPageHeaderProps {
  title: string;
  /** Sub-pages only: where "back" goes. */
  back?: { to: string; label: string };
  /** The single primary action of the page. */
  action?: ReactNode;
}

export const PageHeader = ({ title, back, action }: IPageHeaderProps) => {
  const heading = useStartOfPage();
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
        <h1
          ref={heading}
          tabIndex={-1}
          className="min-w-0 text-2xl font-semibold tracking-tight wrap-anywhere outline-none"
        >
          {title}
        </h1>
        {action}
      </div>
    </div>
  );
};
