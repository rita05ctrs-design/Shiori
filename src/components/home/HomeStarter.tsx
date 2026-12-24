"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { ContentWarningBadge } from "@/components/media/ContentWarningBadge";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { cn, getDisplayTitle } from "@/lib/utils";
import type { MediaItem } from "@/types/media";

const SECTION_CLASS =
  "max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-[calc(6rem+env(safe-area-inset-top))] sm:pt-28 pb-6 sm:pb-10";
const HEADING_CLASS =
  "text-3xl sm:text-4xl font-bold tracking-tight text-white text-balance outline-none";
const PRIMARY_CLASS =
  "inline-flex items-center justify-center h-12 px-6 rounded-full bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default";
const SECONDARY_CLASS =
  "inline-flex items-center justify-center h-12 px-6 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-white text-sm font-semibold transition-colors";

/** Each step replaces the previous one: move the reader and the screen reader to it. */
function useStepHeading() {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}

/** First step of a newcomer: pick a few anime, all added in one go. */
export function StarterPicker({
  items,
  onDone,
}: {
  items: MediaItem[];
  onDone: (picked: MediaItem[]) => void;
}) {
  const { quickAdd } = useShiori();
  const { tr } = useTranslation();
  const headingRef = useStepHeading();
  const [pickedIds, setPickedIds] = useState<number[]>([]);

  const confirm = () => {
    const picked = items.filter((m) => pickedIds.includes(m.id));
    picked.forEach((m) => quickAdd(m, "WATCHING", { quiet: true }));
    onDone(picked);
  };

  return (
    <section className={cn("home-welcome", SECTION_CLASS)}>
      <h1 ref={headingRef} tabIndex={-1} className={HEADING_CLASS}>
        {tr("Choisis 3 animés que tu regardes")}
      </h1>
      <p className="mt-2 text-base text-[#B6BAC8]">
        {tr("Shiori te montre ensuite la date de leur prochain épisode.")}
      </p>

      <div className="mt-6 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
        {items.map((media) => {
          const picked = pickedIds.includes(media.id);
          return (
            <button
              key={media.id}
              type="button"
              aria-pressed={picked}
              onClick={() =>
                setPickedIds((ids) =>
                  picked ? ids.filter((id) => id !== media.id) : [...ids, media.id]
                )
              }
              className="flex flex-col items-stretch justify-start text-left cursor-pointer"
            >
              <span
                className={cn(
                  "relative block aspect-[2/3] rounded-xl overflow-hidden border-2 bg-[#121521] transition-colors",
                  picked ? "border-accent" : "border-white/10 hover:border-white/30"
                )}
              >
                <img
                  src={media.coverImage.large}
                  alt=""
                  className={cn("w-full h-full object-cover", picked && "opacity-60")}
                />
                <ContentWarningBadge media={media} className="absolute top-2 left-2" />
                {picked && (
                  <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-accent text-accent-fg flex items-center justify-center">
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>
                )}
              </span>
              <span className="mt-2 block text-[13px] font-medium text-[#DCDFE9] line-clamp-2">
                {getDisplayTitle(media)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-4 z-20 mt-6 w-fit">
        <button
          type="button"
          disabled={pickedIds.length === 0}
          onClick={confirm}
          className={cn(PRIMARY_CLASS, "shadow-[0_8px_24px_rgba(0,0,0,0.6)] disabled:opacity-100 disabled:bg-[#2A2D3A] disabled:text-[#A8ADBE]")}
        >
          {pickedIds.length === 0
            ? tr("Choisis au moins un animé")
            : tr("Voir les prochains épisodes ({n})", { n: pickedIds.length })}
        </button>
      </div>
      <Link href="/discover" className={cn(SECONDARY_CLASS, "mt-3")}>
        {tr("Chercher un autre titre")}
      </Link>
    </section>
  );
}

/** Second step: the next episode of each title just added. */
export function StarterSchedule({ items, onClose }: { items: MediaItem[]; onClose: () => void }) {
  const { tr, locale } = useTranslation();
  const headingRef = useStepHeading();
  const [now] = useState(() => Date.now());

  const nextEpisode = (media: MediaItem) => {
    const next = media.nextAiringEpisode;
    if (next && next.airingAt * 1000 <= now) {
      return tr("Épisode {n} déjà sorti", { n: next.episode });
    }
    if (next) {
      return tr("Épisode {n} : {date}", {
        n: next.episode,
        date: new Date(next.airingAt * 1000).toLocaleString(locale, {
          weekday: "long",
          day: "numeric",
          month: "long",
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    }
    return media.status === "FINISHED"
      ? tr("Tous les épisodes sont déjà sortis")
      : tr("Prochaine date pas encore annoncée");
  };

  return (
    <section className={SECTION_CLASS}>
      <h1 ref={headingRef} tabIndex={-1} className={HEADING_CLASS}>
        {tr("Ta liste est prête")}
      </h1>
      <p className="mt-2 text-base text-[#B6BAC8]">
        {tr("Ouvre un titre pour indiquer à quel épisode tu en es.")}
      </p>
      <ul className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((media) => (
          <li key={media.id}>
            <Link
              href={`/media/${media.id}`}
              className="flex items-center gap-4 p-3 rounded-2xl card-surface border border-white/[0.08] hover:border-white/25 transition-colors"
            >
              <img
                src={media.coverImage.large}
                alt=""
                className="w-14 h-20 rounded-lg object-cover shrink-0"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white line-clamp-2">
                  {getDisplayTitle(media)}
                </span>
                <span className="mt-1 block text-sm text-[#B6BAC8]">{nextEpisode(media)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/library" className={PRIMARY_CLASS}>
          {tr("Voir ma liste")}
        </Link>
        <button type="button" onClick={onClose} className={cn(SECONDARY_CLASS, "cursor-pointer")}>
          {tr("Continuer vers l'accueil")}
        </button>
      </div>
    </section>
  );
}
