"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";

/** The one effect of a ticked episode: a short pop, only when `value` goes up while on screen. */
export function ProgressPop({
  value,
  className,
  children = value,
}: {
  value: number;
  className?: string;
  children?: React.ReactNode;
}) {
  const [seen, setSeen] = useState({ value, increased: false });
  if (seen.value !== value) setSeen({ value, increased: value > seen.value });

  return (
    <span
      key={value}
      className={cn("inline-block", className, seen.increased && "shiori-count-pop")}
    >
      {children}
    </span>
  );
}

/** Fill of a progress track (the track clips it). Slides instead of resizing: no layout work. */
export function ProgressFill({ pct, className }: { pct: number; className?: string }) {
  return (
    <div
      style={{ transform: `translateX(${Math.min(100, Math.max(0, pct)) - 100}%)` }}
      className={cn(
        "shiori-progress-fill relative z-10 h-full w-full rounded-full bg-gradient-to-r from-accent via-accent-hover to-[#F0B95B]",
        className
      )}
    />
  );
}
