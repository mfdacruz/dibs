"use client";

import { useState } from "react";
import { createDrop, type DropModel } from "@/lib/client/api";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { cn } from "@/lib/client/cn";

function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function CreateDropForm({
  onCreated,
}: {
  onCreated: (dropId: string, name: string, slug: string) => void;
}) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [model, setModel] = useState<DropModel>("unit");
  const [totalUnits, setTotalUnits] = useState("100");
  const [holdTtl, setHoldTtl] = useState("120");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveSlug = slugTouched ? slug : slugify(name);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const units = Number(totalUnits);
    if (!name || !effectiveSlug || !units) {
      setError("Name, slug and units are required.");
      return;
    }
    setSubmitting(true);
    try {
      const { dropId } = await createDrop({
        name,
        slug: effectiveSlug,
        model,
        totalUnits: units,
        holdTtlSeconds: holdTtl ? Number(holdTtl) : undefined,
      });
      onCreated(dropId, name, effectiveSlug);
      setName("");
      setSlug("");
      setSlugTouched(false);
      setTotalUnits("100");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create drop.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Panel>
      <PanelHeader label="Provision drop" />
      <form onSubmit={submit} className="flex flex-col gap-4 p-4">
        <Field label="Drop name">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Aurora Live · Front Row"
            className={inputCls}
          />
        </Field>

        <Field label="Slug" hint="/drop/[slug]">
          <input
            value={effectiveSlug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugify(e.target.value));
            }}
            placeholder="aurora-live-front-row"
            className={inputCls}
          />
        </Field>

        <Field label="Allocation model">
          <div className="grid grid-cols-2 gap-2">
            {(["unit", "counter"] as DropModel[]).map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setModel(m)}
                className={cn(
                  "rounded-[var(--radius)] border px-3 py-2 text-left transition-colors",
                  model === m
                    ? "border-volt bg-volt/10 text-foreground"
                    : "border-hairline bg-inset text-muted hover:text-foreground",
                )}
              >
                <span className="block font-mono text-[11px] uppercase tracking-[0.14em]">
                  {m}
                </span>
                <span className="mt-0.5 block font-mono text-[10px] text-muted">
                  {m === "unit" ? "named seats / codes" : "fungible stock"}
                </span>
              </button>
            ))}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Total units">
            <input
              value={totalUnits}
              onChange={(e) => setTotalUnits(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              className={inputCls}
            />
          </Field>
          <Field label="Hold TTL" hint="seconds">
            <input
              value={holdTtl}
              onChange={(e) => setHoldTtl(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              className={inputCls}
            />
          </Field>
        </div>

        {error && (
          <p className="font-mono text-[11px] text-danger" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="mt-1 rounded-[var(--radius)] bg-volt px-4 py-2.5 font-mono text-[12px] font-semibold uppercase tracking-[0.16em] text-background transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Provisioning…" : "Create drop"}
        </button>
      </form>
    </Panel>
  );
}

const inputCls =
  "w-full rounded-[var(--radius)] border border-hairline bg-inset px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted/60 outline-none focus:border-volt focus:ring-1 focus:ring-volt/40";

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
        {label}
        {hint && <span className="text-muted/70 normal-case tracking-normal">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
