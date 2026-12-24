import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

export const useLiveUpdates = () => {
  const queryClient = useQueryClient();
  useEffect(() => {
    const source = new EventSource("/api/live");
    source.onmessage = (event: MessageEvent<string>) =>
      void queryClient.invalidateQueries({ queryKey: [event.data] });
    return () => source.close();
  }, [queryClient]);
};
