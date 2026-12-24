import { keepPreviousData, useInfiniteQuery, useQuery as useBaseQuery } from "@tanstack/react-query";
import type { IPage } from "@/lib/AbstractService";

export interface IQueryConfig<T> {
  /** First item is the resource name, which mutations use to refresh related data. */
  key: readonly unknown[];
  load: () => Promise<T>;
  enabled?: boolean;
}

/** The previous page stays visible while the next one loads, so the layout does not jump. */
export const useQuery = <T>({ key, load, enabled }: IQueryConfig<T>) => {
  const query = useBaseQuery({ queryKey: key, queryFn: load, enabled, placeholderData: keepPreviousData });
  return { data: query.data, isLoading: query.isLoading, error: query.error, retry: () => void query.refetch() };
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
  return {
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    isLoading: query.isLoading,
    error: query.error,
    retry: () => void query.refetch(),
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => void query.fetchNextPage(),
  };
};
