import { cn } from "@/lib/client/cn";

export function Panel({
  className,
  children,
  scan = false,
}: {
  className?: string;
  children: React.ReactNode;
  scan?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative bg-panel hairline inset-panel rounded-[var(--radius)] overflow-hidden",
        scan && "animate-scan",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PanelHeader({
  label,
  right,
  className,
}: {
  label: string;
  right?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between border-b border-hairline px-4 py-2.5",
        className,
      )}
    >
      <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">{label}</span>
      {right}
    </div>
  );
}
