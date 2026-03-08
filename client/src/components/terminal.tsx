import { useEffect, useRef } from "react";
import { format } from "date-fns";
import { Terminal as TerminalIcon } from "lucide-react";

interface LogEntry {
  timestamp: string;
  level: string;
  message: string;
}

interface TerminalProps {
  logs: LogEntry[];
  status: string;
}

export function Terminal({ logs, status }: TerminalProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  const getLogColor = (level: string) => {
    switch (level.toLowerCase()) {
      case 'error': return 'text-red-400';
      case 'warn': return 'text-yellow-400';
      case 'system': return 'text-blue-400';
      case 'success': return 'text-green-400';
      default: return 'text-zinc-300';
    }
  };

  const isActive = status !== 'success' && status !== 'failed';

  return (
    <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0A0A0B] shadow-2xl flex flex-col h-full">
      {/* Mac-style Terminal Header */}
      <div className="bg-white/5 border-b border-white/5 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-red-500/80"></div>
          <div className="w-3 h-3 rounded-full bg-yellow-500/80"></div>
          <div className="w-3 h-3 rounded-full bg-green-500/80"></div>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
          <TerminalIcon className="w-3 h-3" />
          nova-deploy-process.sh
        </div>
        <div className="w-16"></div> {/* Spacer for centering */}
      </div>

      {/* Terminal Body */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-5 font-mono text-[13px] leading-relaxed terminal-scrollbar"
      >
        {logs.length === 0 ? (
          <div className="text-zinc-600 italic">Waiting for logs...</div>
        ) : (
          <div className="space-y-1.5">
            {logs.map((log, i) => (
              <div key={i} className="flex gap-4 group hover:bg-white/[0.02] px-1 -mx-1 rounded">
                <span className="text-zinc-600 select-none shrink-0">
                  {format(new Date(log.timestamp), 'HH:mm:ss.SSS')}
                </span>
                <span className={`${getLogColor(log.level)} break-all`}>
                  {log.message}
                </span>
              </div>
            ))}
            {isActive && (
              <div className="flex gap-4 mt-4">
                <span className="w-2 h-4 bg-primary/70 animate-pulse block" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
