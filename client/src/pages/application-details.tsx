import { useState, useEffect } from "react";
import { useParams, Link, useLocation } from "wouter";
import { format } from "date-fns";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { 
  ArrowLeft, 
  Github, 
  Settings, 
  Sparkles, 
  TerminalSquare, 
  Cpu, 
  MemoryStick,
  Activity,
  Loader2,
  Save,
  Plus,
  Trash2,
  AlertTriangle
} from "lucide-react";
import { useApplication } from "@/hooks/use-applications";
import { useDeployments, useCreateDeployment } from "@/hooks/use-deployments";
import { useMetrics } from "@/hooks/use-metrics";
import { api, buildUrl } from "@shared/routes";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

export default function ApplicationDetails() {
  const { id } = useParams();
  const appId = id ? parseInt(id, 10) : null;
  
  const { data: app, isLoading: appLoading } = useApplication(appId);
  const { data: deployments, isLoading: deploymentsLoading } = useDeployments(appId);
  const { data: metrics } = useMetrics(appId);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const createDeployment = useCreateDeployment();
  const [deployPrompt, setDeployPrompt] = useState("");
  const [isDeployDialogOpen, setIsDeployDialogOpen] = useState(false);
  const [, setLocation] = useLocation();

  const deleteApp = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", `/api/applications/${appId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/applications"] });
      toast({ title: "Application Deleted", description: "The application has been permanently removed." });
      setLocation("/");
    }
  });

  // Settings State
  const [settings, setSettings] = useState({
    autoDeploy: true,
    primaryBranch: "main",
    envVars: [] as Array<{ key: string, value: string }>
  });

  // Sync settings when app data loads
  useEffect(() => {
    if (app) {
      setSettings({
        autoDeploy: app.autoDeploy ?? true,
        primaryBranch: app.primaryBranch ?? "main",
        envVars: app.envVars || []
      });
    }
  }, [app]);

  const updateSettings = useMutation({
    mutationFn: async (updates: any) => {
      const res = await apiRequest("PATCH", buildUrl(api.applications.update.path, { id: appId! }), updates);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [buildUrl(api.applications.get.path, { id: appId! })] });
      toast({ title: "Settings Saved", description: "Your application configuration has been updated." });
    }
  });

  const handleSaveSettings = () => {
    updateSettings.mutate(settings);
  };

  const addEnvVar = () => {
    setSettings(s => ({ ...s, envVars: [...s.envVars, { key: "", value: "" }] }));
  };

  const removeEnvVar = (index: number) => {
    setSettings(s => ({ ...s, envVars: s.envVars.filter((_, i) => i !== index) }));
  };

  const updateEnvVar = (index: number, field: 'key' | 'value', value: string) => {
    setSettings(s => {
      const newVars = [...s.envVars];
      newVars[index] = { ...newVars[index], [field]: value };
      return { ...s, envVars: newVars };
    });
  };

  const handleDeploy = () => {
    if (!appId || !deployPrompt.trim()) return;
    createDeployment.mutate({
      applicationId: appId,
      instructions: deployPrompt,
    }, {
      onSuccess: () => {
        setIsDeployDialogOpen(false);
        setDeployPrompt("");
      }
    });
  };

  if (appLoading) {
    return (
      <div className="p-8 space-y-6">
        <Skeleton className="h-10 w-1/3 bg-white/5" />
        <Skeleton className="h-64 w-full bg-white/5 rounded-2xl" />
      </div>
    );
  }

  if (!app) {
    return <div className="p-8 text-center text-muted-foreground">Application not found.</div>;
  }

  // Format metrics for the chart
  const chartData = metrics?.map(m => ({
    time: format(new Date(m.timestamp!), 'HH:mm:ss'),
    cpu: m.cpuUsage,
    memory: m.memoryUsage
  })) || [];

  const showRecoveryAlert = app.lastRecoveryAt && (new Date().getTime() - new Date(app.lastRecoveryAt).getTime() < 300000);

  return (
    <div className="max-w-7xl mx-auto p-6 md:p-8 space-y-8 animate-in fade-in duration-500">
      {showRecoveryAlert && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 flex items-center gap-4 text-yellow-500 animate-in slide-in-from-top-4">
          <AlertTriangle className="w-6 h-6 shrink-0" />
          <div className="flex-1">
            <h4 className="font-bold">System Auto-Recovery Active</h4>
            <p className="text-sm opacity-80">
              The application recently exceeded resource limits and was automatically restarted. Previous logs have been preserved in the deployment history.
            </p>
          </div>
          <Button variant="ghost" size="sm" className="hover:bg-yellow-500/20" onClick={() => updateSettings.mutate({ lastRecoveryAt: null })}>
            Dismiss
          </Button>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <Link href="/" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground mb-4 transition-colors">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Applications
          </Link>
          <div className="flex items-center gap-4">
            <h1 className="text-3xl md:text-4xl font-display font-bold text-foreground">{app.name}</h1>
            <StatusBadge status={app.status} className="text-sm px-3 py-1.5" />
          </div>
          <div className="flex items-center gap-4 mt-3 text-muted-foreground text-sm">
            {app.repositoryUrl && (
              <a href={app.repositoryUrl} target="_blank" rel="noreferrer" className="flex items-center hover:text-foreground transition-colors">
                <Github className="w-4 h-4 mr-1.5" />
                {app.repositoryUrl.replace('https://github.com/', '')}
              </a>
            )}
            <span>Created {format(new Date(app.createdAt!), 'MMM d, yyyy')}</span>
          </div>
        </div>

        <Dialog open={isDeployDialogOpen} onOpenChange={setIsDeployDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-gradient-to-r from-primary to-primary/90 text-white shadow-lg shadow-primary/20 hover:shadow-primary/40 rounded-full px-6 h-12 font-semibold border border-primary/50">
              <Sparkles className="w-5 h-5 mr-2" />
              New AI Deployment
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[600px] bg-card border-white/10 shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-2xl font-display flex items-center gap-2">
                <Sparkles className="w-6 h-6 text-primary" />
                AI Deployment Engine
              </DialogTitle>
              <DialogDescription className="text-base text-muted-foreground pt-2">
                Describe how you want to deploy this application. NovaOps will automatically detect the stack, generate configs, and execute the deployment.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Textarea 
                placeholder="e.g. Deploy my Node.js express app using a multi-stage Dockerfile. Expose port 3000 and set NODE_ENV to production."
                className="min-h-[150px] bg-background/50 border-white/10 text-lg p-4 focus:ring-primary/30 rounded-xl"
                value={deployPrompt}
                onChange={(e) => setDeployPrompt(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setIsDeployDialogOpen(false)}>Cancel</Button>
              <Button 
                onClick={handleDeploy} 
                disabled={createDeployment.isPending || !deployPrompt.trim()}
                className="bg-primary text-primary-foreground px-8"
              >
                {createDeployment.isPending ? "Initiating..." : "Deploy Now"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="bg-white/5 border border-white/5 p-1 rounded-xl mb-6">
          <TabsTrigger value="overview" className="rounded-lg px-6 data-[state=active]:bg-primary data-[state=active]:text-white">Overview</TabsTrigger>
          <TabsTrigger value="deployments" className="rounded-lg px-6 data-[state=active]:bg-primary data-[state=active]:text-white">Deployments</TabsTrigger>
          <TabsTrigger value="settings" className="rounded-lg px-6 data-[state=active]:bg-primary data-[state=active]:text-white">Settings</TabsTrigger>
        </TabsList>
        
        {/* OVERVIEW TAB */}
        <TabsContent value="overview" className="space-y-6 animate-in slide-in-from-bottom-2">
          {app.description && (
            <Card className="p-6 border-white/5 bg-white/[0.02]">
              <h3 className="font-semibold mb-2">About</h3>
              <p className="text-muted-foreground">{app.description}</p>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 p-6 border-white/5 bg-white/[0.02] min-h-[400px] flex flex-col">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-semibold flex items-center gap-2">
                  <Activity className="w-5 h-5 text-accent" />
                  Live Metrics
                </h3>
                <div className="flex items-center gap-4 text-sm">
                  <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-primary" /> CPU</div>
                  <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-accent" /> Memory</div>
                </div>
              </div>
              
              <div className="flex-1 w-full min-h-[300px]">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorMemory" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="hsl(var(--accent))" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="hsl(var(--accent))" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                      <XAxis dataKey="time" stroke="rgba(255,255,255,0.3)" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis stroke="rgba(255,255,255,0.3)" fontSize={12} tickLine={false} axisLine={false} unit="%" />
                      <Tooltip 
                        contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}
                        itemStyle={{ color: '#fff' }}
                      />
                      <Area type="monotone" dataKey="cpu" stroke="hsl(var(--primary))" strokeWidth={2} fillOpacity={1} fill="url(#colorCpu)" />
                      <Area type="monotone" dataKey="memory" stroke="hsl(var(--accent))" strokeWidth={2} fillOpacity={1} fill="url(#colorMemory)" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-muted-foreground border border-dashed border-white/10 rounded-xl">
                    No metrics data available yet.
                  </div>
                )}
              </div>
            </Card>

            <div className="space-y-6">
              <Card className="p-6 border-white/5 bg-white/[0.02]">
                <h3 className="font-semibold flex items-center gap-2 mb-4 text-muted-foreground">
                  <Cpu className="w-4 h-4" /> Current CPU
                </h3>
                <div className="text-4xl font-display font-bold">
                  {chartData.length > 0 ? chartData[chartData.length - 1].cpu : '0'}%
                </div>
              </Card>
              <Card className="p-6 border-white/5 bg-white/[0.02]">
                <h3 className="font-semibold flex items-center gap-2 mb-4 text-muted-foreground">
                  <MemoryStick className="w-4 h-4" /> Current Memory
                </h3>
                <div className="text-4xl font-display font-bold">
                  {chartData.length > 0 ? chartData[chartData.length - 1].memory : '0'}%
                </div>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* DEPLOYMENTS TAB */}
        <TabsContent value="deployments" className="animate-in slide-in-from-bottom-2">
          <Card className="border-white/5 bg-card overflow-hidden rounded-2xl shadow-xl shadow-black/10">
            {deploymentsLoading ? (
              <div className="p-8 text-center"><Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" /></div>
            ) : deployments?.length === 0 ? (
              <div className="p-16 text-center text-muted-foreground">
                <TerminalSquare className="w-12 h-12 mx-auto mb-4 opacity-20" />
                <p>No deployments history found.</p>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {deployments?.sort((a,b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime()).map((dep) => (
                  <Link key={dep.id} href={`/deployments/${dep.id}`}>
                    <div className="p-6 hover:bg-white/[0.02] transition-colors cursor-pointer flex items-center justify-between group">
                      <div className="flex items-center gap-6">
                        <div className="w-12 h-12 rounded-xl bg-white/5 flex flex-col items-center justify-center font-mono text-xs font-bold text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary transition-colors border border-white/5">
                          #{dep.id}
                        </div>
                        <div>
                          <div className="flex items-center gap-3 mb-1">
                            <h4 className="font-semibold text-lg line-clamp-1 max-w-[400px]">
                              {dep.instructions}
                            </h4>
                          </div>
                          <div className="text-sm text-muted-foreground flex items-center gap-3">
                            <span>{format(new Date(dep.createdAt!), 'MMM d, HH:mm')}</span>
                            {dep.techStack && (
                              <>
                                <span>•</span>
                                <span className="font-mono text-xs text-accent">{dep.techStack}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-6">
                        <StatusBadge status={dep.status} />
                        <ArrowLeft className="w-5 h-5 text-muted-foreground group-hover:text-primary rotate-180 transition-all opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0" />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>
        
        {/* SETTINGS TAB */}
        <TabsContent value="settings" className="animate-in slide-in-from-bottom-2">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="md:col-span-2 space-y-6">
              <Card className="p-6 border-white/5 bg-white/[0.02] rounded-2xl">
                <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
                  <Settings className="w-5 h-5 text-primary" />
                  General Configuration
                </h3>
                
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label className="text-base">Automatic Deployment</Label>
                      <p className="text-sm text-muted-foreground">Trigger a new deployment automatically when code is pushed.</p>
                    </div>
                    <Switch 
                      checked={settings.autoDeploy} 
                      onCheckedChange={(checked) => setSettings(s => ({ ...s, autoDeploy: checked }))} 
                    />
                  </div>
                  
                  <Separator className="bg-white/5" />
                  
                  <div className="space-y-2">
                    <Label>Primary Branch</Label>
                    <div className="flex gap-2">
                      <Input 
                        value={settings.primaryBranch} 
                        onChange={(e) => setSettings(s => ({ ...s, primaryBranch: e.target.value }))}
                        className="bg-background/50 border-white/10 max-w-xs" 
                      />
                      <Button variant="outline" size="sm" className="border-white/10" onClick={() => window.open(`${app.repositoryUrl}/tree/${settings.primaryBranch}`, '_blank')}>
                        View Branch
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">The default branch used for production rollouts.</p>
                  </div>
                </div>
              </Card>

              <Card className="p-6 border-white/5 bg-white/[0.02] rounded-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-primary" />
                    AI Optimization
                  </h3>
                  <Switch defaultChecked />
                </div>
                <p className="text-sm text-muted-foreground mb-4">
                  Enable AI-driven resource scaling and performance tuning for this application.
                </p>
              </Card>

              <Card className="p-6 border-white/5 bg-white/[0.02] rounded-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <Activity className="w-5 h-5 text-blue-400" />
                    Health Checks
                  </h3>
                  <StatusBadge status="healthy" />
                </div>
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">HTTP Endpoint</span>
                    <span className="font-mono text-xs">/health</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Uptime</span>
                    <span className="text-green-400">99.9%</span>
                  </div>
                </div>
              </Card>

              <Card className="p-6 border-white/5 bg-white/[0.02] rounded-2xl">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <TerminalSquare className="w-5 h-5 text-accent" />
                    Environment Variables
                  </h3>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => {
                      const csv = settings.envVars.map(v => `${v.key},${v.value}`).join('\n');
                      const blob = new Blob([csv], { type: 'text/csv' });
                      const url = window.URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${app.name}-env.csv`;
                      a.click();
                    }} className="text-muted-foreground hover:text-foreground">
                      Export CSV
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => {
                      const input = document.createElement('input');
                      input.type = 'file';
                      input.accept = '.csv';
                      input.onchange = (e: any) => {
                        const file = e.target.files[0];
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          const content = event.target?.result as string;
                          const lines = content.split('\n');
                          const newVars = lines.map(l => {
                            const parts = l.split(',');
                            if (parts.length < 2) return null;
                            const key = parts[0];
                            const value = parts.slice(1).join(',');
                            return { key: key?.trim(), value: value?.trim() };
                          }).filter((v): v is { key: string, value: string } => !!(v && v.key && v.value));
                          setSettings(s => ({ ...s, envVars: [...s.envVars, ...newVars] }));
                        };
                        reader.readAsText(file);
                      };
                      input.click();
                    }} className="text-muted-foreground hover:text-foreground">
                      Import CSV
                    </Button>
                    <Button variant="ghost" size="sm" onClick={addEnvVar} className="text-accent hover:text-accent hover:bg-accent/10">
                      <Plus className="w-4 h-4 mr-1" /> Add Variable
                    </Button>
                  </div>
                </div>

                <div className="space-y-4">
                  {settings.envVars.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground border border-dashed border-white/5 rounded-xl">
                      No environment variables configured.
                    </div>
                  ) : (
                    settings.envVars.map((v, i) => (
                      <div key={i} className="flex gap-3 items-start">
                        <Input 
                          placeholder="KEY" 
                          value={v.key} 
                          onChange={(e) => updateEnvVar(i, 'key', e.target.value)}
                          className="font-mono text-xs uppercase bg-background/50 border-white/10" 
                        />
                        <Input 
                          placeholder="VALUE" 
                          type="password"
                          value={v.value} 
                          onChange={(e) => updateEnvVar(i, 'value', e.target.value)}
                          className="font-mono text-xs bg-background/50 border-white/10" 
                        />
                        <Button variant="ghost" size="icon" onClick={() => removeEnvVar(i)} className="text-muted-foreground hover:text-destructive">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="p-6 border-white/5 bg-primary/5 rounded-2xl border-primary/20">
                <h4 className="font-semibold mb-2">Deploy Changes</h4>
                <p className="text-sm text-muted-foreground mb-6">
                  Update your application's production settings. This will affect future deployments.
                </p>
                <Button 
                  onClick={handleSaveSettings} 
                  disabled={updateSettings.isPending}
                  className="w-full bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                >
                  {updateSettings.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                  Save Settings
                </Button>
              </Card>

              <Card className="p-6 border-destructive/10 bg-destructive/5 rounded-2xl border">
                <h4 className="font-semibold text-destructive mb-2">Danger Zone</h4>
                <p className="text-sm text-muted-foreground mb-6">
                  Permanently delete this application and all associated deployment history.
                </p>
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="destructive" className="w-full">
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete Application
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Are you absolutely sure?</DialogTitle>
                      <DialogDescription>
                        This action cannot be undone. This will permanently delete the
                        application <strong>{app.name}</strong> and remove all data from our servers.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="flex justify-end gap-3 mt-4">
                      <DialogTrigger asChild>
                        <Button variant="ghost">Cancel</Button>
                      </DialogTrigger>
                      <Button 
                        variant="destructive" 
                        onClick={() => deleteApp.mutate()}
                        disabled={deleteApp.isPending}
                      >
                        {deleteApp.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                        Delete Permanently
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </Card>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
