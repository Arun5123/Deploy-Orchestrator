import { Link, useLocation } from "wouter";
import { 
  Server, 
  LayoutDashboard, 
  Activity, 
  Settings, 
  Terminal,
  Hexagon,
  LifeBuoy
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter
} from "@/components/ui/sidebar";

interface AppSidebarProps {
  onSupportClick?: () => void;
}

export function AppSidebar({ onSupportClick }: AppSidebarProps) {
  const [location] = useLocation();

  const navigation = [
    { title: "Dashboard", url: "/", icon: LayoutDashboard },
    // { title: "Applications", url: "/", icon: Server },
    // { title: "Metrics", url: "#", icon: Activity },
    // { title: "Environments", url: "#", icon: Hexagon },
    // { title: "Settings", url: "#", icon: Settings },
  ];

  return (
    <Sidebar className="border-r border-border bg-sidebar-background">
      <SidebarHeader className="p-6">
        <Link href="/" className="flex items-center gap-3 transition-opacity hover:opacity-80">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-accent shadow-lg shadow-primary/20">
            <Terminal className="w-4 h-4 text-white" />
          </div>
          <span className="font-display font-bold text-xl tracking-tight text-white">Nova<span className="text-primary">Ops</span></span>
        </Link>
      </SidebarHeader>
      
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs uppercase tracking-wider text-muted-foreground/70 font-semibold mb-2 px-6">
            Platform
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="px-3 gap-1">
              {navigation.map((item) => {
                const isActive = location === item.url && item.url === "/" || (item.url !== "/" && location.startsWith(item.url));
                
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton 
                      asChild 
                      isActive={isActive}
                      className={`
                        rounded-md transition-all duration-200 py-5
                        ${isActive 
                          ? 'bg-primary/10 text-primary font-medium shadow-sm border border-primary/10' 
                          : 'text-muted-foreground hover:bg-white/5 hover:text-foreground'}
                      `}
                    >
                      <Link href={item.url} className="flex items-center gap-3">
                        <item.icon className={`w-5 h-5 ${isActive ? 'text-primary' : ''}`} />
                        <span className="text-[15px]">{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-6">
        <button
          onClick={onSupportClick}
          className="w-full flex items-center gap-3 p-3 rounded-lg bg-white/5 border border-white/5 hover:bg-white/10 hover:border-accent/30 transition-all cursor-pointer data-[testid=button-support]"
          data-testid="button-support"
        >
          <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center">
            <LifeBuoy className="w-4 h-4 text-accent" />
          </div>
          <div className="flex flex-col text-left">
            <span className="text-sm font-medium text-foreground">Support</span>
            <span className="text-xs text-muted-foreground">Contact Admin</span>
          </div>
        </button>
      </SidebarFooter>
    </Sidebar>
  );
}
