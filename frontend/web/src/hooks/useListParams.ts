import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";

const SEARCH_DELAY_MS = 300;

/** Search and page live in the URL, so Back, reload and shared links keep the view. */
export const useListParams = () => {
  const [params, setParams] = useSearchParams();
  const search = params.get("q") ?? "";
  const page = Math.max(1, Math.trunc(Number(params.get("page"))) || 1);
  const [text, setText] = useState(search);

  useEffect(() => {
    if (text === search) return;
    const timer = setTimeout(() => setParams(text ? { q: text } : {}, { replace: true }), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, search, setParams]);

  const setPage = (next: number) => {
    setParams({ ...(search && { q: search }), ...(next > 1 && { page: String(next) }) });
  };
  return { search, text, setText, page, setPage };
};

interface IClampedPage {
  page: number;
  setPage: (page: number) => void;
  pageSize: number;
  total: number | undefined;
}

/** Steps back when the current page no longer exists, e.g. after deleting its last row. */
export const useClampedPage = ({ page, setPage, pageSize, total }: IClampedPage) => {
  const lastPage = total === undefined ? page : Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage, setPage]);
};
