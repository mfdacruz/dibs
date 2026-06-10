import { cn } from "@/lib/client/cn";

const REGION_TONES: Record<string, string> = {
  "N. Virginia": "text-volt border-volt/40",
  Ohio: "text-amber border-amber/40",
  "Oregon (witness)": "text-muted-2 border-hairline",
  Frankfurt: "text-volt border-volt/40",
  Ireland: "text-amber border-amber/40",
  Tokyo: "text-danger border-danger/40",
  Mumbai: "text-amber border-amber/40",
};

export function RegionBadge({
  region,
  className,
}: {
  region: string | null;
  className?: string;
}) {
  const label = region ?? "unknown";
  const tone = (region && REGION_TONES[region]) ?? "text-muted-2 border-hairline";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] rounded-[var(--radius)]",
        tone,
        className,
      )}
    >
      <span className="size-1 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}
