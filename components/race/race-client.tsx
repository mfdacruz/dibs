"use client";

import { useCallback, useState } from "react";
import {
  confirmReservation,
  createDrop,
  newBuyerId,
  newIdempotencyKey,
  reserve,
  setDropStatus,
  type ReserveResult,
} from "@/lib/client/api";
import { cn } from "@/lib/client/cn";
import { shortId } from "@/lib/client/format";

type PanelState = "idle" | "firing" | "won" | "sold_out";

interface RegionPanelDef {
  key: "a" | "b";
  aws: string;
  label: string;
}

const PANELS: RegionPanelDef[] = [
  { key: "a", aws: "us-east-1", label: "N. Virginia" },
  { key: "b", aws: "us-east-2", label: "Ohio" },
];

interface RaceResult {
  winner: "a" | "b";
  orderId: string;
  region: string;
}

export function RaceClient() {
  const [arming, setArming] = useState(false);
  const [armed, setArmed] = useState(false);
  const [firing, setFiring] = useState(false);
  const [states, setStates] = useState<Record<"a" | "b", PanelState>>({
    a: "idle",
    b: "idle",
  });
  const [result, setResult] = useState<RaceResult | null>(null);
  const [dropId, setDropId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  const arm = useCallback(async () => {
    setArming(true);
    setError(null);
    try {
      const slug = `race-${Date.now().toString(36)}`;
      const { dropId: id } = await createDrop({
        name: "1-Unit Drop",
        slug,
        model: "unit",
        totalUnits: 1,
        holdTtlSeconds: 120,
      });
      await setDropStatus(id, "live");
      setDropId(id);
      setArmed(true);
      setStates({ a: "idle", b: "idle" });
      setResult(null);
    } catch {
      setError("Could not provision the race drop. Check the API is reachable.");
    } finally {
      setArming(false);
    }
  }, []);

  const fireBoth = useCallback(async () => {
    if (!dropId || firing) return;
    setFiring(true);
    setStates({ a: "firing", b: "firing" });
    setResult(null);

    // Two buyers, two idempotency keys, fired at the same instant at the two endpoints.
    const reqA = reserve({
      dropId,
      buyerId: newBuyerId(),
      idempotencyKey: newIdempotencyKey(),
    });
    const reqB = reserve({
      dropId,
      buyerId: newBuyerId(),
      idempotencyKey: newIdempotencyKey(),
    });

    const [resA, resB] = await Promise.all([reqA, reqB]);

    const winnerKey: "a" | "b" | null = resA.ok ? "a" : resB.ok ? "b" : null;
    const winningRes: ReserveResult | null = resA.ok ? resA : resB.ok ? resB : null;

    setStates({
      a: resA.ok ? "won" : "sold_out",
      b: resB.ok ? "won" : "sold_out",
    });

    if (winnerKey && winningRes && winningRes.ok) {
      // Confirm the winner to mint a real order id.
      const confirmed = await confirmReservation(
        winningRes.reservationId,
        newIdempotencyKey(),
      );
      const panel = PANELS.find((p) => p.key === winnerKey)!;
      setResult({
        winner: winnerKey,
        orderId: confirmed.orderId ?? winningRes.reservationId,
        region: panel.label,
      });
    } else {
      setError("Both endpoints reported sold out — re-arm to run again.");
    }

    setArmed(false);
    setFiring(false);
    setRound((r) => r + 1);
  }, [dropId, firing]);

  const ready = armed && !firing;

  return (
    <div className="flex flex-col gap-6">
      {/* Panels */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_auto_1fr] md:items-stretch">
        <RegionPanel def={PANELS[0]} state={states.a} />

        <div className="flex items-center justify-center">
          <div className="flex flex-col items-center gap-2">
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-muted md:block">
              vs
            </span>
            <div className="hidden h-full w-px bg-hairline md:block" aria-hidden />
          </div>
        </div>

        <RegionPanel def={PANELS[1]} state={states.b} />
      </div>

      {/* Center readout */}
      <CenterReadout result={result} firing={firing} round={round} />

      {/* Controls */}
      <div className="flex flex-col items-center gap-3">
        {!armed ? (
          <button
            onClick={arm}
            disabled={arming}
            className="rounded-[var(--radius)] border border-hairline bg-inset px-6 py-3 font-mono text-[12px] font-semibold uppercase tracking-[0.18em] text-foreground transition-colors hover:border-volt disabled:opacity-50"
          >
            {arming ? "Provisioning 1 unit…" : result ? "Re-arm · new 1-unit drop" : "Arm the race"}
          </button>
        ) : (
          <button
            onClick={fireBoth}
            disabled={!ready}
            className="group relative w-full max-w-md overflow-hidden rounded-[var(--radius)] bg-danger px-6 py-5 font-mono text-lg font-extrabold uppercase tracking-[0.22em] text-background transition-all hover:opacity-90 disabled:opacity-50"
            style={{ boxShadow: "0 0 28px -8px var(--color-danger)" }}
          >
            {firing ? "Firing…" : "Fire both"}
          </button>
        )}
        {error && (
          <p className="font-mono text-[11px] text-amber" role="alert">
            {error}
          </p>
        )}
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
          {armed
            ? "1 unit armed · both endpoints live"
            : "arm to provision a fresh single-unit drop"}
        </p>
      </div>
    </div>
  );
}

function RegionPanel({ def, state }: { def: RegionPanelDef; state: PanelState }) {
  const won = state === "won";
  const lost = state === "sold_out";
  return (
    <div
      className={cn(
        "relative flex flex-col rounded-[var(--radius)] border bg-panel inset-panel transition-colors",
        won && "border-volt/60 glow-volt",
        lost && "border-danger/50",
        !won && !lost && "border-hairline",
        state === "firing" && "animate-scan",
      )}
    >
      <div className="flex items-center justify-between border-b border-hairline px-4 py-2.5">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground">
          {def.aws}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          {def.label}
        </span>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-10">
        <div
          className={cn(
            "flex size-3 items-center justify-center rounded-full",
            won ? "bg-volt" : lost ? "bg-danger" : "bg-muted",
            state === "firing" && "bg-amber animate-live",
          )}
          aria-hidden
        />
        <div
          className={cn(
            "font-sans text-3xl font-extrabold uppercase tracking-tight sm:text-4xl",
            won && "text-volt animate-tick",
            lost && "text-danger",
            (state === "idle" || state === "firing") && "text-muted",
          )}
        >
          {state === "idle" && "Standby"}
          {state === "firing" && "Firing"}
          {won && "Won"}
          {lost && "Sold Out"}
        </div>
        <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
          {won ? "claimed the unit" : lost ? "lost the race" : "strongly-consistent endpoint"}
        </div>
      </div>
    </div>
  );
}

function CenterReadout({
  result,
  firing,
  round,
}: {
  result: RaceResult | null;
  firing: boolean;
  round: number;
}) {
  return (
    <div className="rounded-[var(--radius)] border border-hairline bg-inset px-4 py-5 text-center">
      <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
        Single order minted
      </div>
      <div
        key={round}
        className={cn(
          "mt-2 font-mono text-2xl font-bold tabular-nums sm:text-3xl",
          result ? "text-volt animate-tick" : "text-muted",
        )}
      >
        {firing ? "resolving…" : result ? shortId(result.orderId, 10, 8) : "— — —"}
      </div>
      {result && (
        <div className="mt-2 flex items-center justify-center gap-2 font-mono text-[11px] text-muted">
          <span>winning region</span>
          <span className="text-volt">{result.region}</span>
        </div>
      )}
    </div>
  );
}
