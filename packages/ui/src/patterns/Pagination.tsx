import { Button } from "../primitives/button";

export interface IPagerProps {
  page: number;
  pageSize: number;
  total: number | undefined;
  onPageChange: (page: number) => void;
}

/** For offset lists: a range, a total, and both directions. Hidden when everything fits. */
export const Pager = ({ page, pageSize, total = 0, onPageChange }: IPagerProps) => {
  if (total <= pageSize) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const format = new Intl.NumberFormat().format;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4 pt-4 text-sm">
      <p className="text-muted-foreground tabular-nums">
        {format(first)}–{format(last)} of {format(total)}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        <Button variant="outline" size="sm" disabled={last >= total} onClick={() => onPageChange(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  );
};

export interface ILoadMoreProps {
  hasMore: boolean;
  isPending: boolean;
  onLoadMore: () => void;
}

/** For cursor lists, which have no total and no page numbers. */
export const LoadMore = ({ hasMore, isPending, onLoadMore }: ILoadMoreProps) =>
  hasMore && (
    <div className="flex justify-center pt-4">
      <Button variant="outline" size="sm" disabled={isPending} onClick={onLoadMore}>
        {isPending ? "Loading…" : "Load more"}
      </Button>
    </div>
  );
