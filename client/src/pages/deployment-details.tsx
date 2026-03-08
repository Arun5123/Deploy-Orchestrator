import { useEffect } from "react";
import { useParams, Link } from "wouter";
import { format } from "date-fns";
import { 
  ArrowLeft, 
  RotateCcw, 
  Box, 
  FileCode2, 
  Terminal as TerminalIcon,
  CheckCircle2,
  CircleDashed,
  Loader2,
  XCircle,
  Settings,
  X,
  StopCircle,
  Play
} from "lucide-react";
import { useDeployment, useRollbackDeployment } from "@/hooks/use-deployments";
import { api, buildUrl } from "@shared/routes";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Terminal } from "@/components/terminal";
import { StatusBadge } from "@/components/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";

const DEPLOYMENT_STEPS = ['queued', 'parsing', 'building', 'deploying', 'success'];

export default function DeploymentDetails() {
  const { id } = useParams();
  const deploymentId = id ? parseInt(id, 10) : null;
  
  const { data: deployment, isLoading } = useDeployment(deploymentId);
  const rollback = useRollbackDeployment();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!deploymentId) return;

    const eventSource = new EventSource(`/api/deployments/${deploymentId}/stream`, {
      withCredentials: true,
    });

    const onDeploymentUpdate = (event: MessageEvent) => {
      try {
        const nextDeployment = JSON.parse(event.data);
        queryClient.setQueryData([api.deployments.get.path, deploymentId], nextDeployment);

        if (nextDeployment?.applicationId) {
          queryClient.setQueryData(
            [api.deployments.list.path, nextDeployment.applicationId],
            (current: any[] | undefined) => {
              if (!Array.isArray(current)) return current;
              const found = current.some((item) => item.id === nextDeployment.id);
              if (!found) return current;
              return current.map((item) => (item.id === nextDeployment.id ? nextDeployment : item));
            },
          );
        }
      } catch (error) {
        console.error("Failed to process deployment stream update:", error);
      }
    };

    eventSource.addEventListener("deployment.update", onDeploymentUpdate as EventListener);

    return () => {
      eventSource.removeEventListener("deployment.update", onDeploymentUpdate as EventListener);
      eventSource.close();
    };
  }, [deploymentId, queryClient]);

  const cancelMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", buildUrl(api.deployments.cancel.path, { id }));
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [buildUrl(api.deployments.get.path, { id: deploymentId! })] });
      toast({ title: "Success", description: "Deployment cancelled" });
    }
  });

  const stopMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", buildUrl(api.deployments.stop.path, { id }));
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [buildUrl(api.deployments.get.path, { id: deploymentId! })] });
      toast({ title: "Success", description: "Deployment stopped" });
    }
  });

  const restartMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", buildUrl(api.deployments.restart.path, { id }));
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [buildUrl(api.deployments.get.path, { id: deploymentId! })] });
      toast({ title: "Success", description: "Deployment restarted" });
    }
  });

  if (isLoading) {
    return (
      <div className="p-8 space-y-6 h-screen">
        <Skeleton className="h-8 w-1/4 bg-white/5" />
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 h-[calc(100vh-150px)]">
          <Skeleton className="xl:col-span-2 h-full bg-white/5 rounded-2xl" />
          <Skeleton className="h-full bg-white/5 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!deployment) {
    return <div className="p-8 text-center text-muted-foreground">Deployment not found.</div>;
  }

  const isFailed = deployment.status === 'failed';
  const currentStepIndex = isFailed 
    ? 4 // Failed takes the last spot
    : DEPLOYMENT_STEPS.indexOf(deployment.status);
    
  const steps = [...DEPLOYMENT_STEPS];
  if (isFailed) steps[4] = 'failed';

  const isComplete = deployment.status === 'success' || deployment.status === 'failed';

  return (
    <div className="flex flex-col h-screen max-w-[1600px] mx-auto p-4 md:p-6 overflow-hidden animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex items-center justify-between shrink-0 mb-6 bg-card border border-white/5 rounded-2xl p-4 px-6 shadow-lg shadow-black/20">
        <div className="flex items-center gap-6">
          <Link href={`/applications/${deployment.applicationId}`} className="p-2 hover:bg-white/5 rounded-lg transition-colors text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="w-px h-8 bg-white/10"></div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-display font-bold text-foreground">Deployment #{deployment.id}</h1>
              <StatusBadge status={deployment.status} className="text-xs" />
            </div>
            <p className="text-sm text-muted-foreground mt-1 line-clamp-1 max-w-xl">
              "{deployment.instructions}"
            </p>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted-foreground hidden lg:inline-block">
            Started: {format(new Date(deployment.createdAt!), 'MMM d, HH:mm:ss')}
          </span>
          {!isComplete && (
            <div className="flex items-center gap-2">
              <Button 
                variant="outline" 
                size="sm"
                className="border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/10 hover:text-yellow-300 h-9"
                onClick={() => cancelMutation.mutate(deployment.id)}
                disabled={cancelMutation.isPending}
              >
                <X className={`w-4 h-4 mr-2 ${cancelMutation.isPending ? 'animate-spin' : ''}`} />
                Cancel
              </Button>
              <Button 
                variant="outline" 
                size="sm"
                className="border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300 h-9"
                onClick={() => stopMutation.mutate(deployment.id)}
                disabled={stopMutation.isPending}
              >
                <StopCircle className={`w-4 h-4 mr-2 ${stopMutation.isPending ? 'animate-spin' : ''}`} />
                Stop
              </Button>
            </div>
          )}
          {isComplete && (
            <div className="flex items-center gap-2">
              <Button 
                variant="outline" 
                size="sm"
                className="border-blue-500/30 text-blue-400 hover:bg-blue-500/10 hover:text-blue-300 h-9"
                onClick={() => restartMutation.mutate(deployment.id)}
                disabled={restartMutation.isPending}
              >
                <Play className={`w-4 h-4 mr-2 ${restartMutation.isPending ? 'animate-spin' : ''}`} />
                Restart
              </Button>
              <Button 
                variant="outline" 
                size="sm"
                className="border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300 h-9"
                onClick={() => rollback.mutate(deployment.id)}
                disabled={rollback.isPending}
              >
                <RotateCcw className={`w-4 h-4 mr-2 ${rollback.isPending ? 'animate-spin' : ''}`} />
                {rollback.isPending ? "Rolling Back..." : "Rollback"}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 flex-1 min-h-0">
        
        {/* Left Column: Timeline & Terminal */}
        <div className="xl:col-span-2 flex flex-col gap-6 min-h-0">
          
          {/* Visual Stepper */}
          <Card className="p-6 border-white/5 bg-card shrink-0 shadow-lg shadow-black/10 rounded-2xl">
            <div className="flex items-center justify-between relative">
              <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-0.5 bg-white/5 z-0" />
              <div 
                className="absolute left-0 top-1/2 -translate-y-1/2 h-0.5 bg-primary z-0 transition-all duration-700 ease-in-out" 
                style={{ width: `${(currentStepIndex / (steps.length - 1)) * 100}%` }}
              />
              
              {steps.map((step, index) => {
                const isCompleted = index < currentStepIndex || (index === currentStepIndex && isComplete);
                const isCurrent = index === currentStepIndex && !isComplete;
                const isError = step === 'failed';

                return (
                  <div key={step} className="relative z-10 flex flex-col items-center gap-2 bg-card px-2">
                    <div className={`
                      w-10 h-10 rounded-full flex items-center justify-center text-background shadow-lg transition-all duration-500
                      ${isError ? 'bg-red-500 shadow-red-500/50' 
                        : isCompleted ? 'bg-primary shadow-primary/30' 
                        : isCurrent ? 'bg-background border-2 border-primary text-primary shadow-[0_0_15px_rgba(var(--primary),0.5)]' 
                        : 'bg-background border-2 border-white/10 text-muted-foreground'}
                    `}>
                      {isError ? <XCircle className="w-5 h-5 text-white" /> 
                        : isCurrent ? <Loader2 className="w-5 h-5 animate-spin" />
                        : isCompleted ? <CheckCircle2 className="w-5 h-5 text-white" />
                        : <CircleDashed className="w-5 h-5" />}
                    </div>
                    <span className={`text-xs font-semibold uppercase tracking-wider ${isCurrent ? 'text-primary' : isError ? 'text-red-400' : isCompleted ? 'text-foreground' : 'text-muted-foreground'}`}>
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Terminal Window */}
          <div className="flex-1 min-h-[400px]">
            <Terminal logs={deployment.logs || []} status={deployment.status} />
          </div>
        </div>

        {/* Right Column: Details Sidebar */}
        <Card className="flex flex-col border-white/5 bg-card overflow-hidden shadow-xl shadow-black/20 rounded-2xl">
          <div className="p-4 border-b border-white/5 bg-white/[0.02] flex items-center gap-2">
            <Box className="w-5 h-5 text-primary" />
            <h3 className="font-semibold text-lg">Deployment Configuration</h3>
          </div>
          
          <ScrollArea className="flex-1">
            <div className="p-6 space-y-8">
              
              <div>
                <h4 className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-3 flex items-center gap-2">
                  <TerminalIcon className="w-4 h-4" /> Detected Stack
                </h4>
                <div className="bg-background/50 border border-white/5 rounded-xl p-4 font-mono text-sm text-accent">
                  {deployment.techStack || "Detecting..."}
                </div>
              </div>

              <div>
                <h4 className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-3 flex items-center gap-2">
                  <FileCode2 className="w-4 h-4" /> Generated Dockerfile
                </h4>
                <div className="bg-[#0A0A0B] border border-white/10 rounded-xl p-4 overflow-x-auto terminal-scrollbar">
                  {deployment.dockerfile ? (
                    <pre className="font-mono text-[13px] text-zinc-300 leading-relaxed">
                      <code>{deployment.dockerfile}</code>
                    </pre>
                  ) : (
                    <div className="text-zinc-600 italic text-sm font-mono flex items-center gap-2">
                      <Loader2 className="w-3 h-3 animate-spin" /> Awaiting generation...
                    </div>
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-3 flex items-center gap-2">
                  <Settings className="w-4 h-4" /> Pipeline Config
                </h4>
                <div className="bg-[#0A0A0B] border border-white/10 rounded-xl p-4 overflow-x-auto terminal-scrollbar">
                  {deployment.pipelineConfig ? (
                    <pre className="font-mono text-[13px] text-green-400/80 leading-relaxed">
                      <code>{deployment.pipelineConfig}</code>
                    </pre>
                  ) : (
                    <div className="text-zinc-600 italic text-sm font-mono flex items-center gap-2">
                      <Loader2 className="w-3 h-3 animate-spin" /> Awaiting configuration...
                    </div>
                  )}
                </div>
              </div>

            </div>
          </ScrollArea>
        </Card>

      </div>
    </div>
  );
}
