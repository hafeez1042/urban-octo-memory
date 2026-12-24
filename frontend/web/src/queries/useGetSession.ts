import { useQuery } from "@/hooks/useQuery";
import { sessionService } from "@/services/session.service";

export const useGetSession = () => useQuery({ key: ["session"], load: sessionService.getActor });
