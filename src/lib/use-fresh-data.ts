import { useEffect, useState } from "react";

export const STALE_AFTER_MS = 60 * 60 * 1000;

/** Shows the page's own data at once; when it is over an hour old, the browser asks AniList for newer. */
export function useFreshData<T>(initial: T, dataAt: number, load: () => Promise<T>): T {
  const [data, setData] = useState(initial);
  useEffect(() => {
    if (Date.now() - dataAt < STALE_AFTER_MS) return;
    let cancelled = false;
    load()
      .then((fresh) => {
        if (!cancelled) setData(fresh);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [dataAt, load]);
  return data;
}
