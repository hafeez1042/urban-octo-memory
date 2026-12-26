import { useLocation } from "react-router";

interface IOrigin {
  from: string;
}

/** The `state` of a link to a form, so that the form leads back to the same search and page. */
export const useOrigin = (): IOrigin => {
  const { pathname, search } = useLocation();
  return { from: pathname + search };
};

/** Where the person came from, or `fallback` when the page was opened from a bookmark. */
export const useReturnPath = (fallback: string) => {
  const state = useLocation().state as IOrigin | null;
  return state?.from ?? fallback;
};
