import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
export function useMarket<T>(path: string, enabled = true, refresh = false) {
  return useQuery({
    queryKey: ["market", path],
    enabled,
    queryFn: async ({ signal }) =>
      (await apiClient.get<T>("/market/" + path, { signal, timeout: 24000 }))
        .data,
    staleTime: refresh ? 60000 : 300000,
    refetchInterval: refresh ? 180000 : false,
  });
}
