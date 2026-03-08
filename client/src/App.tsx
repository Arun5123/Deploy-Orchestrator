import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider } from "@/components/ui/sidebar";
import NotFound from "@/pages/not-found";
import { useState } from "react";

import { AppSidebar } from "@/components/layout/app-sidebar";
import Dashboard from "@/pages/dashboard";
import CreateApplication from "@/pages/create-application";
import ApplicationDetails from "@/pages/application-details";
import DeploymentDetails from "@/pages/deployment-details";
import { SupportModal } from "@/components/support-modal";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard}/>
      <Route path="/applications/new" component={CreateApplication}/>
      <Route path="/applications/:id" component={ApplicationDetails}/>
      <Route path="/deployments/:id" component={DeploymentDetails}/>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const [supportOpen, setSupportOpen] = useState(false);
  
  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "4rem",
  };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <SidebarProvider style={style as React.CSSProperties}>
          <div className="flex min-h-screen w-full bg-background selection:bg-primary/20">
            <AppSidebar onSupportClick={() => setSupportOpen(true)} />
            <main className="flex-1 overflow-auto relative">
              {/* Global background glow effect */}
              <div className="absolute top-[-10%] left-[20%] w-[40%] h-[40%] bg-primary/10 rounded-full blur-[120px] pointer-events-none z-0" />
              <div className="absolute bottom-[-10%] right-[10%] w-[30%] h-[40%] bg-accent/5 rounded-full blur-[100px] pointer-events-none z-0" />
              
              <div className="relative z-10 w-full min-h-full">
                <Router />
              </div>
            </main>
          </div>
          <SupportModal open={supportOpen} onOpenChange={setSupportOpen} />
        </SidebarProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
