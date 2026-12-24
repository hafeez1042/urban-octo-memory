import { queryClient } from "@/hooks/queryClient";
import { useQuery } from "@/hooks/useQuery";
import { sessionService } from "@/services/session.service";

const key = ["session"];
const load = sessionService.getActor;

export const useGetSession = () => useQuery({ key, load });

/** After signing in again. */
export const reloadSession = () => queryClient.fetchQuery({ queryKey: key, queryFn: load, staleTime: 0 });
