export interface IPlace {
  /** Leaves the line, also while waiting. */
  signal?: AbortSignal;
  /** Somebody else is first. */
  onWait?: () => void;
}

const waitFor = (earlier: Promise<void>, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();
    const leave = () => reject(signal?.reason as Error);
    signal?.addEventListener("abort", leave, { once: true });
    void earlier.then(() => {
      signal?.removeEventListener("abort", leave);
      resolve();
    });
  });

/** Lets one at a time through, in the order they came. */
export const createLine = () => {
  let last = Promise.resolve();
  let length = 0;
  return async <T>(work: () => Promise<T>, { signal, onWait }: IPlace = {}): Promise<T> => {
    const earlier = last;
    let leave = () => {};
    const left = new Promise<void>((resolve) => (leave = resolve));
    last = earlier.then(() => left);
    length += 1;
    try {
      if (length > 1) onWait?.();
      await waitFor(earlier, signal);
      return await work();
    } finally {
      length -= 1;
      leave();
    }
  };
};
