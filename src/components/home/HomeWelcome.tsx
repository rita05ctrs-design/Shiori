"use client";

import React from "react";
import Link from "next/link";
import { ContentWarningBadge } from "@/components/media/ContentWarningBadge";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import type { MediaItem } from "@/types/media";

/** First screen of a visitor whose list is still empty. */
export function HomeWelcome({ items, onStart }: { items: MediaItem[]; onStart: () => void }) {
  const { openAuthModal, isAuthenticated } = useShiori();
  const { tr } = useTranslation();

  return (
    <section className="home-welcome max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-[calc(6.5rem+env(safe-area-inset-top))] sm:pt-36 pb-6 sm:pb-12 grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
      <div className="lg:col-span-7">
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.06] text-white text-balance">
          {tr("Ne perds plus jamais le fil de tes animés")}
        </h1>
        <p className="mt-4 text-base sm:text-lg text-[#B6BAC8] leading-relaxed max-w-xl">
          {tr("Shiori retient ton épisode, t'annonce le prochain et te dit où le regarder.")}
        </p>
        <div className="mt-7 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center justify-center h-12 px-6 rounded-full bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold transition-colors cursor-pointer"
          >
            {tr("Commencer sans compte")}
          </button>
          <Link
            href="/settings#anilist"
            className="inline-flex items-center justify-center h-12 px-6 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-white text-sm font-semibold transition-colors"
          >
            {tr("Importer ma liste")}
          </Link>
        </div>
        <p className="mt-4 text-sm text-[#9A9EAE]">
          {tr("Gratuit. Import depuis AniList ou MyAnimeList.")}{" "}
          {!isAuthenticated && (
            <button
              type="button"
              onClick={() => openAuthModal("signin")}
              className="py-2 text-white underline underline-offset-4 cursor-pointer"
            >
              {tr("J'ai déjà un compte")}
            </button>
          )}
        </p>
      </div>

      <div className="lg:col-span-5 grid grid-cols-3 gap-3 sm:gap-4">
        {items.slice(0, 3).map((media) => {
          const title = media.title.english || media.title.romaji || "";
          return (
            <Link
              key={media.id}
              href={`/media/${media.id}`}
              className="relative block aspect-[2/3] rounded-xl overflow-hidden border border-white/10 hover:border-white/30 transition-colors bg-[#121521]"
            >
              <img src={media.coverImage.large} alt={title} className="w-full h-full object-cover" />
              <ContentWarningBadge media={media} className="absolute top-2 left-2" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
