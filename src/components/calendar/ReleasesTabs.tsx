"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { CalendarClock, CalendarDays, ListChecks } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";

export type ReleasesTab = "planning" | "episodes" | "seasons";

/** One bar for /calendar and /episodes. `onSelect` switches in place, on the page that holds both views. */
export function ReleasesTabs({
  active,
  onSelect,
}: {
  active: ReleasesTab;
  onSelect?: (tab: "planning" | "seasons") => void;
}) {
  const { t, tr } = useTranslation();
  const tabs = [
    { id: "planning" as const, label: tr("Planning"), icon: CalendarDays },
    { id: "episodes" as const, label: tr("Épisodes"), icon: ListChecks },
    { id: "seasons" as const, label: tr("Saisons"), icon: CalendarClock },
  ];

  return (
    <nav
      aria-label={t("nav.releases")}
      className="inline-flex items-center p-1 rounded-xl bg-surface/95 border border-white/[0.1] self-start shrink-0"
    >
      {tabs.map(({ id, label, icon: Icon }) => {
        const className = cn(
          "relative px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap",
          active === id ? "text-accent-fg" : "text-[#9AA0B5] hover:text-white"
        );
        const current = active === id ? ("page" as const) : undefined;
        const content = (
          <>
            {active === id && (
              <motion.span
                layoutId="sorties-main-tab-pill"
                transition={{ type: "spring", stiffness: 430, damping: 32, mass: 0.8 }}
                className="absolute inset-0 rounded-lg bg-accent shadow-accent"
              />
            )}
            <Icon className="w-3.5 h-3.5 relative z-10" />
            <span className="relative z-10">{label}</span>
          </>
        );
        return id !== "episodes" && onSelect ? (
          <button key={id} type="button" aria-current={current} onClick={() => onSelect(id)} className={className}>
            {content}
          </button>
        ) : (
          <Link
            key={id}
            href={id === "episodes" ? "/episodes" : `/calendar?tab=${id}`}
            aria-current={current}
            className={className}
          >
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
