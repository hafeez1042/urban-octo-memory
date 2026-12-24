import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

/** Keeps open pages up to date. Returns whether the console can be reached. */
export const useLiveUpdates = () => {
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(true);
  useEffect(() => {
    // The browser tries again by itself when the connection is lost.
    const source = new EventSource("/api/live");
    source.onopen = () => {
      setIsConnected(true);
      // What happened in the meantime was not announced.
      void queryClient.invalidateQueries();
    };
    source.onerror = () => setIsConnected(false);
    source.onmessage = (event: MessageEvent<string>) =>
      void queryClient.invalidateQueries({ queryKey: [event.data] });
    return () => source.close();
  }, [queryClient]);
  return isConnected;
};
