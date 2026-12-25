"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Shuffle } from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { pickForTwo } from "@/lib/pick-for-two";
import type { PublicUserProfile } from "@/types/media";

export function TonightForTwo({ friend }: { friend: PublicUserProfile }) {
  const { library } = useShiori();
  const { tr, tGenre } = useTranslation();
  const [index, setIndex] = useState(0);
  const picks = useMemo(
    () => pickForTwo(library, friend.libraryPreview ?? []),
    [library, friend.libraryPreview]
  );

  const pick = picks[index % Math.max(1, picks.length)];
  if (!pick) return null;

  const name = friend.displayName;
  return (
    <div className="relative z-10 pt-5 border-t border-white/[0.07] space-y-3">
      <h3 className="text-base font-bold text-white">{tr("On regarde quoi ce soir ?")}</h3>
      <div className="flex items-center gap-4 rounded-2xl bg-white/[0.04] border border-white/[0.09] p-3">
        <Link
          key={pick.mediaId}
          href={`/media/${pick.mediaId}`}
          className="shiori-card-enter flex items-center gap-4 min-w-0 flex-1"
        >
          <img
            src={pick.coverImage}
            alt=""
            className="w-16 h-24 rounded-xl object-cover border border-white/12 shrink-0"
          />
          <span className="min-w-0 space-y-1">
            <span className="block text-sm sm:text-base font-semibold text-white line-clamp-2">
              {pick.title}
            </span>
            <span className="block text-xs text-kinpaku">
              {pick.why === "both"
                ? tr("Prévu dans vos deux listes")
                : pick.why === "mine"
                  ? tr("Dans votre liste, et dans les goûts de {name}", { name })
                  : tr("Dans la liste de {name}, et dans vos goûts", { name })}
            </span>
            <span className="block text-[11px] text-[#8E93A6] truncate">
              {pick.genres.slice(0, 3).map((g) => tGenre(g)).join(" · ")}
            </span>
          </span>
        </Link>
        {picks.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex((i) => i + 1)}
            className="h-10 px-3.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>{tr("Autre idée")}</span>
          </button>
        )}
      </div>
    </div>
  );
}
