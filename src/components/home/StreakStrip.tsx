"use client";

import React, { useMemo } from "react";
import { Flame } from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { computeStreak, localDay, previousDay } from "@/lib/active-days";
import { cn } from "@/lib/utils";

/** Shown from the first day on, so an empty streak never reads as a reproach. */
export function StreakStrip({ className }: { className?: string }) {
  const { activeDays, hydrated } = useShiori();
  const { tr, locale } = useTranslation();
  const { current, best, doneToday } = useMemo(() => computeStreak(activeDays), [activeDays]);

  if (!hydrated || current === 0) return null;

  const week = [localDay()];
  while (week.length < 7) week.unshift(previousDay(week[0]));
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "narrow" });

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl card-surface border border-white/[0.08]",
        className
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <Flame
          className={cn("w-6 h-6 shrink-0", doneToday ? "text-orange-400 fill-orange-400/30" : "text-[#7A7F94]")}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">
            {current === 1 ? tr("Premier jour de série") : tr("{n} jours d'affilée", { n: current })}
          </p>
          <p className="text-xs text-[#9A9EAE]">
            {doneToday
              ? tr("C'est fait pour aujourd'hui · record : {n} j", { n: best })
              : tr("Un épisode ou un chapitre aujourd'hui la prolonge")}
          </p>
        </div>
      </div>
      <div aria-hidden="true" className="flex items-center gap-1.5">
        {week.map((day) => (
          <span
            key={day}
            className={cn(
              "w-7 h-7 rounded-full border flex items-center justify-center text-[11px] font-mono",
              activeDays.includes(day)
                ? "bg-orange-400/20 border-orange-400/50 text-orange-200"
                : "border-white/[0.1] text-[#7A7F94]"
            )}
          >
            {weekday.format(new Date(`${day}T12:00:00`))}
          </span>
        ))}
      </div>
    </div>
  );
}
