"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/client/cn";

// Big tabular number that "snaps" with a mechanical tick when it changes (esp. on decrement).
export function TickingNumber({
  value,
  className,
  tickClassName = "animate-tick",
}: {
  value: number;
  className?: string;
  tickClassName?: string;
}) {
  const prev = useRef(value);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (prev.current !== value) {
      setTick((t) => t + 1);
      prev.current = value;
    }
  }, [value]);

  return (
    <span
      key={tick}
      className={cn("inline-block font-mono tabular-nums", tick > 0 && tickClassName, className)}
    >
      {value.toLocaleString()}
    </span>
  );
}
