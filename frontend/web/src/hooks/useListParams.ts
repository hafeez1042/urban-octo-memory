import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";

const SEARCH_DELAY_MS = 300;

/** Changes some parameters and keeps the rest, such as a tab. An empty value removes one. */
const withParams = (current: URLSearchParams, changes: Record<string, string>) => {
  const next = new URLSearchParams(current);
  for (const [name, value] of Object.entries(changes)) {
    if (value) next.set(name, value);
    else next.delete(name);
  }
  return next;
};

const toPage = (text: string | null) => {
  const page = Number(text);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
};

/** Search and page live in the URL, so Back, reload and shared links keep the view. */
export const useListParams = () => {
  const [params, setParams] = useSearchParams();
  const search = params.get("q") ?? "";
  const page = toPage(params.get("page"));
  const [text, setText] = useState(search);
  const sent = useRef(search);

  // The address changed, and not by typing: Back, or a link to the whole list. The box follows.
  useEffect(() => {
    if (search === sent.current) return;
    sent.current = search;
    setText(search);
  }, [search]);

  useEffect(() => {
    if (text === search) return;
    const timer = setTimeout(() => {
      sent.current = text;
      setParams((current) => withParams(current, { q: text, page: "" }), { replace: true });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, search, setParams]);

  const setPage = (next: number, options?: { replace: boolean }) =>
    setParams((current) => withParams(current, { page: next > 1 ? String(next) : "" }), options);
  return { search, text, setText, page, setPage };
};

interface IClampedPage {
  page: number;
  setPage: (page: number, options?: { replace: boolean }) => void;
  pageSize: number;
  /** `total` of `useListQuery`: undefined until this very list has been loaded. */
  total: number | undefined;
}

/** Steps back when the current page no longer exists, e.g. after deleting its last row. */
export const useClampedPage = ({ page, setPage, pageSize, total }: IClampedPage) => {
  const lastPage = total === undefined ? page : Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (page > lastPage) setPage(lastPage, { replace: true });
  }, [page, lastPage, setPage]);
};
