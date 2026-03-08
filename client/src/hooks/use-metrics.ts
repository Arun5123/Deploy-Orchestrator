import { useQuery } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";

export function useMetrics(applicationId: number | null) {
  return useQuery({
    queryKey: [api.metrics.list.path, applicationId],
    queryFn: async () => {
      if (!applicationId) return [];
      const url = buildUrl(api.metrics.list.path, { appId: applicationId });
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch metrics");
      return api.metrics.list.responses[200].parse(await res.json());
    },
    enabled: !!applicationId,
    refetchInterval: 5000, // Update metrics every 5 seconds
  });
}
