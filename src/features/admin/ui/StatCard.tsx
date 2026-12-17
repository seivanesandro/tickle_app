import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: ReactNode;
  unit?: ReactNode;
  icon: LucideIcon;
  valueClassName?: string;
  children?: ReactNode;
}

/** Moldura comum a todos os cartões de contadores do /admin. */
export function StatCard({ label, value, unit, icon: Icon, valueClassName, children }: StatCardProps) {
  return (
    <div className="rounded-xl border bg-card p-6 shadow-sm flex flex-col justify-between space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">{label}</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className={cn("text-3xl font-extrabold text-foreground", valueClassName)}>{value}</span>
            {unit && <span className="text-sm text-muted-foreground font-medium">{unit}</span>}
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-primary/10 text-primary shrink-0">
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {children}
    </div>
  );
}

interface ProgressBarProps {
  percent: number;
  barClassName: string;
}

export function ProgressBar({ percent, barClassName }: ProgressBarProps) {
  return (
    <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
      <div className={cn("h-full transition-all duration-300", barClassName)} style={{ width: `${percent}%` }} />
    </div>
  );
}

export function toPercent(value: number, max: number): number {
  return Math.min(100, Math.round((value / Math.max(1, max)) * 100));
}
