"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/client/cn";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/race", label: "Two-Region Race" },
];

export function SiteNav() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between px-4 md:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="flex size-6 items-center justify-center rounded-[var(--radius)] bg-volt text-background">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M2 8.5L6 12.5L14 3.5" stroke="currentColor" strokeWidth="2.4" />
            </svg>
          </span>
          <span className="font-sans text-lg font-extrabold tracking-tight text-foreground">
            DIBS
          </span>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-muted sm:inline">
            / exactly-once
          </span>
        </Link>

        <nav className="flex items-center gap-1">
          {LINKS.map((l) => {
            const active = pathname === l.href || pathname.startsWith(l.href + "/");
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "rounded-[var(--radius)] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors",
                  active
                    ? "bg-graphite text-foreground"
                    : "text-muted hover:text-foreground hover:bg-graphite/50",
                )}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
