import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl, type DeploymentInput } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";

export function useDeployments(applicationId: number | null) {
  return useQuery({
    queryKey: [api.deployments.list.path, applicationId],
    queryFn: async () => {
      if (!applicationId) return [];
      const url = buildUrl(api.deployments.list.path, { appId: applicationId });
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch deployments");
      return api.deployments.list.responses[200].parse(await res.json());
    },
    enabled: !!applicationId,
  });
}

export function useDeployment(id: number | null) {
  return useQuery({
    queryKey: [api.deployments.get.path, id],
    queryFn: async () => {
      if (!id) return null;
      const url = buildUrl(api.deployments.get.path, { id });
      const res = await fetch(url, { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch deployment");
      return api.deployments.get.responses[200].parse(await res.json());
    },
    enabled: !!id,
    // Poll every 2 seconds while the deployment is active
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status && (status === 'success' || status === 'failed')) {
        return false;
      }
      return 2000;
    }
  });
}

export function useCreateDeployment() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (data: DeploymentInput) => {
      const validated = api.deployments.create.input.parse(data);
      const res = await fetch(api.deployments.create.path, {
        method: api.deployments.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      if (!res.ok) {
        if (res.status === 400) {
          const error = api.deployments.create.responses[400].parse(await res.json());
          throw new Error(error.message);
        }
        throw new Error("Failed to start deployment");
      }
      return api.deployments.create.responses[201].parse(await res.json());
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [api.deployments.list.path, data.applicationId] });
      toast({ title: "Deployment Started", description: "Your natural language instructions are being processed." });
    },
    onError: (error) => {
      toast({ variant: "destructive", title: "Deployment Failed", description: error.message });
    }
  });
}

export function useRollbackDeployment() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(api.deployments.rollback.path, { id });
      const res = await fetch(url, {
        method: api.deployments.rollback.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to initiate rollback");
      return api.deployments.rollback.responses[200].parse(await res.json());
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [api.deployments.get.path, data.id] });
      queryClient.invalidateQueries({ queryKey: [api.deployments.list.path, data.applicationId] });
      toast({ title: "Rollback Initiated", description: "Restoring previous stable state." });
    },
    onError: (error) => {
      toast({ variant: "destructive", title: "Rollback Error", description: error.message });
    }
  });
}
