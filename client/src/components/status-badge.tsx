import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Clock, PlayCircle, XCircle, Loader2, Cpu } from "lucide-react";

interface StatusBadgeProps {
  status: string;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  switch (status.toLowerCase()) {
    case "success":
      return (
        <Badge variant="outline" className={`bg-green-500/10 text-green-400 border-green-500/20 gap-1.5 py-1 ${className}`}>
          <CheckCircle2 className="w-3.5 h-3.5" />
          Success
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="outline" className={`bg-red-500/10 text-red-400 border-red-500/20 gap-1.5 py-1 ${className}`}>
          <XCircle className="w-3.5 h-3.5" />
          Failed
        </Badge>
      );
    case "queued":
      return (
        <Badge variant="outline" className={`bg-zinc-500/10 text-zinc-400 border-zinc-500/20 gap-1.5 py-1 ${className}`}>
          <Clock className="w-3.5 h-3.5" />
          Queued
        </Badge>
      );
    case "parsing":
      return (
        <Badge variant="outline" className={`bg-accent/10 text-accent border-accent/20 gap-1.5 py-1 ${className}`}>
          <Cpu className="w-3.5 h-3.5 animate-pulse" />
          AI Parsing
        </Badge>
      );
    case "building":
      return (
        <Badge variant="outline" className={`bg-yellow-500/10 text-yellow-400 border-yellow-500/20 gap-1.5 py-1 ${className}`}>
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Building
        </Badge>
      );
    case "deploying":
      return (
        <Badge variant="outline" className={`bg-primary/10 text-primary border-primary/20 gap-1.5 py-1 ${className}`}>
          <PlayCircle className="w-3.5 h-3.5 animate-pulse" />
          Deploying
        </Badge>
      );
    case "idle":
    default:
      return (
        <Badge variant="outline" className={`bg-white/5 text-muted-foreground border-white/10 gap-1.5 py-1 ${className}`}>
          Idle
        </Badge>
      );
  }
}
