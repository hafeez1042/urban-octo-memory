import { useInfiniteQuery, useQuery as useBaseQuery, type UseQueryResult } from "@tanstack/react-query";
import { toast } from "@repo/ui/primitives/sonner";
import type { IPage } from "@/lib/AbstractService";

export interface IQueryConfig<T> {
  /** First item is the resource name, which mutations use to refresh related data. */
  key: readonly unknown[];
  load: () => Promise<T>;
  enabled?: boolean;
}

/** When a refresh fails, what is on the screen stays: someone may be typing in it. */
const errorOf = ({ data, error }: Pick<UseQueryResult, "data" | "error">) =>
  data === undefined ? error : null;

const toResult = <T>(query: UseQueryResult<T>) => ({
  data: query.data,
  isLoading: query.isLoading,
  error: errorOf(query),
  retry: () => void query.refetch(),
});

/** For one record. Always loaded again when a page opens, so a form never starts from an old copy. */
export const useQuery = <T>({ key, load, enabled }: IQueryConfig<T>) =>
  toResult(useBaseQuery({ queryKey: key, queryFn: load, enabled, gcTime: 0 }));

/** For a list. The rows stay visible while the next page loads, so the layout does not jump. */
export const useListQuery = <T>({ key, load, enabled }: IQueryConfig<IPage<T>>) => {
  const query = useBaseQuery<IPage<T>>({
    queryKey: key,
    queryFn: load,
    enabled,
    placeholderData: (previous) => (previous?.items.length ? previous : undefined),
  });
  /** Of this list, and not of the one that is still visible while it loads. */
  const total = query.isPlaceholderData ? undefined : query.data?.meta.total;
  return { ...toResult(query), total };
};

export interface ICursorQueryConfig<T> {
  key: readonly unknown[];
  load: (cursor: string | undefined) => Promise<IPage<T>>;
}

/** For endpoints whose repository declares `pagination = "cursor"`. */
export const useCursorQuery = <T>({ key, load }: ICursorQueryConfig<T>) => {
  const query = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.meta.nextCursor ?? undefined,
  });
  const loadMore = async () => {
    const { isFetchNextPageError, error } = await query.fetchNextPage();
    if (isFetchNextPageError) toast.error(error?.message);
  };
  return {
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    isLoading: query.isLoading,
    error: errorOf(query),
    retry: () => void query.refetch(),
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => void loadMore(),
  };
};
