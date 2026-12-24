import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

/** Keeps open pages up to date. Returns whether the console can be reached. */
export const useLiveUpdates = () => {
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(true);
  useEffect(() => {
    let source: EventSource | undefined;
    const connect = () => {
      // The browser tries again by itself when the connection is lost.
      source = new EventSource("/api/live");
      source.onopen = () => {
        setIsConnected(true);
        // What happened in the meantime was not announced.
        void queryClient.invalidateQueries();
      };
      source.onerror = () => setIsConnected(false);
      source.onmessage = (event: MessageEvent<string>) =>
        void queryClient.invalidateQueries({ queryKey: [event.data] });
    };
    /** Not in the background: a browser keeps no more than six connections, for all tabs together. */
    const follow = () => {
      source?.close();
      if (!document.hidden) connect();
    };
    follow();
    document.addEventListener("visibilitychange", follow);
    return () => {
      document.removeEventListener("visibilitychange", follow);
      source?.close();
    };
  }, [queryClient]);
  return isConnected;
};
