import { Link } from "wouter";
import { Plus, Server, Github, ExternalLink, ArrowRight, Sparkles } from "lucide-react";
import { useApplications } from "@/hooks/use-applications";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { data: applications, isLoading } = useApplications();

  return (
    <div className="max-w-7xl mx-auto p-6 md:p-8 space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-display font-bold text-foreground">Applications</h1>
          <p className="text-muted-foreground mt-2 text-lg">Manage and monitor your deployed services.</p>
        </div>
        <Link href="/applications/new">
          <Button className="bg-white text-black hover:bg-white/90 shadow-lg shadow-white/10 transition-all font-semibold rounded-full px-6 h-12">
            <Plus className="w-5 h-5 mr-2" />
            New Application
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map(i => (
            <Card key={i} className="p-6 h-48 border-white/5 bg-white/[0.02]">
              <Skeleton className="h-6 w-1/2 mb-4 bg-white/5" />
              <Skeleton className="h-4 w-3/4 mb-8 bg-white/5" />
              <Skeleton className="h-8 w-1/3 bg-white/5" />
            </Card>
          ))}
        </div>
      ) : applications?.length === 0 ? (
        <div className="text-center py-24 border border-dashed border-white/10 rounded-2xl bg-white/[0.01]">
          <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Server className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-semibold mb-2">No applications yet</h3>
          <p className="text-muted-foreground mb-8 max-w-md mx-auto">Create your first application to start deploying with natural language instructions.</p>
          <Link href="/applications/new">
            <Button variant="outline" className="border-white/10 hover:bg-white/5">
              Create Application
            </Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {applications?.map((app) => (
            <Link key={app.id} href={`/applications/${app.id}`}>
              <Card className="group relative p-6 bg-card hover:bg-white/[0.04] border-white/5 hover:border-white/10 transition-all duration-300 cursor-pointer overflow-hidden rounded-2xl hover:shadow-2xl hover:shadow-black/50">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                
                <div className="relative z-10 flex flex-col h-full">
                  <div className="flex items-start justify-between mb-4">
                    <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center group-hover:scale-110 group-hover:bg-primary/20 transition-all duration-300">
                      <Server className="w-6 h-6 text-primary group-hover:text-primary-foreground" />
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <StatusBadge status={app.status} />
                      {app.autoDeploy && (
                        <div className="flex items-center gap-1 text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
                          <Sparkles className="w-3 h-3 text-primary" />
                          Auto-Deploy
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <h3 className="text-xl font-bold mb-2 group-hover:text-primary transition-colors">{app.name}</h3>
                  <p className="text-muted-foreground text-sm line-clamp-2 mb-6 flex-1">
                    {app.description || "No description provided."}
                  </p>
                  
                  <div className="flex items-center justify-between mt-auto pt-4 border-t border-white/5">
                    <div className="flex items-center text-xs text-muted-foreground">
                      <Github className="w-4 h-4 mr-2" />
                      <span className="truncate max-w-[150px]">{app.repositoryUrl || "No repo"}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
