"use client";

import React from "react";
import { useTranslation } from "@/hooks/useTranslation";
import {
  getContentWarningToneClasses,
  resolveContentWarning,
  type ContentWarningSubject,
} from "@/lib/content-warnings";
import { cn } from "@/lib/utils";

/** Same warning on every poster. Renders nothing when the title has no confirmed nudity. */
export function ContentWarningBadge({
  media,
  className,
}: {
  media: ContentWarningSubject;
  className?: string;
}) {
  const { tr } = useTranslation();
  const warning = resolveContentWarning(media);
  if (!warning) return null;

  const intensity =
    warning.nudityRank !== null
      ? ` (${tr("Intensité nudité AniList : {pct}%", { pct: warning.nudityRank })})`
      : "";
  return (
    <span
      title={`${tr(warning.labelKey)} — ${tr(warning.detailKey)}${intensity}`}
      className={cn(
        "px-1.5 py-[2px] rounded-md border text-[9px] sm:text-[9.5px] font-bold uppercase tracking-wider leading-tight pointer-events-auto cursor-help",
        getContentWarningToneClasses(warning.level).cardBadge,
        className
      )}
    >
      {tr(warning.badgeKey)}
    </span>
  );
}
