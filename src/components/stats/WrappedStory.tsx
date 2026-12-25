"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { animate, useReducedMotionConfig } from "framer-motion";
import { Pause, Play, Share2, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";
import type { ShioriWrappedSummary } from "@/lib/stats";

function CountUp({ value, still }: { value: number; still: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { locale } = useTranslation();
  const [initial] = useState(() => (still ? value : 0).toLocaleString(locale));

  useEffect(() => {
    if (still) return;
    const run = animate(0, value, {
      duration: 1.4,
      ease: [0.23, 1, 0.32, 1],
      onUpdate: (n) => {
        if (ref.current) ref.current.textContent = Math.round(n).toLocaleString(locale);
      },
    });
    return () => run.stop();
  }, [value, still, locale]);

  return (
    <>
      <span aria-hidden="true" ref={ref} className="tabular-nums">
        {initial}
      </span>
      <span className="sr-only">{value.toLocaleString(locale)}</span>
    </>
  );
}

/** Full-screen year recap: one figure per screen, moving on by itself. */
export function WrappedStory({
  wrapped,
  busiestMonth,
  onShare,
  onClose,
}: {
  wrapped: ShioriWrappedSummary;
  busiestMonth: string | null;
  onShare: () => void;
  onClose: () => void;
}) {
  const { tr, tGenre } = useTranslation();
  const still = Boolean(useReducedMotionConfig());
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  const big = "text-7xl sm:text-9xl font-extrabold tracking-tight text-white";
  const label = "text-lg sm:text-2xl font-semibold text-[#D6D9E6]";
  const covers = wrapped.topTitles.slice(0, 3);

  const slides: React.ReactNode[] = [
    <>
      <p className={label}>{tr("Votre année en")}</p>
      <p className={big}>{wrapped.year}</p>
      <p className={label}>{tr("{n} titres suivis", { n: wrapped.titlesTracked })}</p>
    </>,
    wrapped.episodesWatched > 0 && (
      <>
        <p className={big}>
          <CountUp value={wrapped.episodesWatched} still={still} />
        </p>
        <p className={label}>{tr("épisodes vus")}</p>
      </>
    ),
    wrapped.chaptersRead > 0 && (
      <>
        <p className={big}>
          <CountUp value={wrapped.chaptersRead} still={still} />
        </p>
        <p className={label}>{tr("chapitres lus")}</p>
      </>
    ),
    wrapped.estimatedHours > 0 && (
      <>
        <p className={big}>
          <CountUp value={Math.round(wrapped.estimatedHours)} still={still} />
        </p>
        <p className={label}>{tr("heures dans d'autres mondes")}</p>
        {busiestMonth && (
          <p className="text-sm text-[#9A9EAE]">
            {tr("Votre mois le plus intense : {month}", { month: busiestMonth })}
          </p>
        )}
      </>
    ),
    wrapped.topGenres.length > 0 && (
      <>
        <p className={label}>{tr("Vos genres de l'année")}</p>
        <ol className="space-y-2">
          {wrapped.topGenres.slice(0, 3).map((g, i) => (
            <li
              key={g.genre}
              style={{ "--shiori-delay": `${i * 80}ms` } as React.CSSProperties}
              className={cn(
                "shiori-card-enter font-extrabold tracking-tight",
                i === 0 ? "text-5xl sm:text-7xl text-white" : "text-3xl sm:text-4xl text-[#B8BCCB]"
              )}
            >
              {tGenre(g.genre)}
            </li>
          ))}
        </ol>
      </>
    ),
    covers.length > 0 && (
      <>
        <p className={label}>{tr("Vos préférés")}</p>
        <ol className="flex items-start justify-center gap-3 sm:gap-6">
          {covers.map((item, i) => (
            <li
              key={item.mediaId}
              style={{ "--shiori-delay": `${i * 80}ms` } as React.CSSProperties}
              className="shiori-card-enter w-24 sm:w-44 space-y-2"
            >
              <img
                src={item.coverImage}
                alt=""
                className="w-full aspect-[2/3] rounded-2xl object-cover border border-white/15"
              />
              <p className="text-xs sm:text-sm font-semibold text-white line-clamp-2">{item.title}</p>
            </li>
          ))}
        </ol>
      </>
    ),
    <>
      <p className={label}>{tr("Votre profil de l'année")}</p>
      <p className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white">
        {tr(wrapped.archetype.title)}
      </p>
      <p className="text-base text-[#B8BCCB] max-w-md mx-auto">{tr(wrapped.archetype.subtitle)}</p>
      <button
        type="button"
        onClick={onShare}
        className="relative z-10 h-11 px-6 rounded-full bg-white text-[#090A0F] hover:bg-[#ECEBE6] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
      >
        <Share2 className="w-4 h-4" />
        <span>{tr("Partager le lien")}</span>
      </button>
    </>,
  ].filter(Boolean);

  const last = slides.length - 1;
  const go = useCallback((step: number) => setIndex((i) => Math.min(last, Math.max(0, i + step))), [last]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      document.documentElement.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowRight") go(1);
    else if (e.key === "ArrowLeft") go(-1);
    else if (e.key === "Tab") {
      const items = [...(dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
      const edge = e.shiftKey ? items[0] : items[items.length - 1];
      const atEdge = document.activeElement === edge || document.activeElement === dialogRef.current;
      if (!atEdge || (!e.shiftKey && document.activeElement === dialogRef.current)) return;
      e.preventDefault();
      (e.shiftKey ? items[items.length - 1] : items[0])?.focus();
    }
  };

  const control =
    "w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white flex items-center justify-center cursor-pointer transition-colors";

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Shiori Wrapped ${wrapped.year}`}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-[120] bg-[#08090F] outline-none flex flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            "radial-gradient(90vmax 60vmax at 15% 0%, var(--shiori-accent), transparent 60%), radial-gradient(80vmax 60vmax at 100% 100%, var(--shiori-secondary), transparent 60%)",
        }}
      />

      <div className="relative z-20 space-y-3">
        <div aria-hidden="true" className="flex gap-1.5">
          {slides.map((_, i) => (
            <span key={i} className="h-1 flex-1 rounded-full bg-white/20 overflow-hidden">
              {i < index || (still && i === index) ? (
                <span className="block h-full bg-white" />
              ) : i === index ? (
                <span
                  className="shiori-story-bar block h-full bg-white"
                  style={{ animationPlayState: paused ? "paused" : "running" }}
                  onAnimationEnd={() => go(1)}
                />
              ) : null}
            </span>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          {!still && index < last && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? tr("Reprendre") : tr("Mettre en pause")}
              className={control}
            >
              {paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4 fill-current" />}
            </button>
          )}
          <button type="button" onClick={onClose} aria-label={tr("Fermer")} className={control}>
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => go(-1)}
        disabled={index === 0}
        aria-label={tr("Écran précédent")}
        className="absolute inset-y-0 left-0 w-1/3 z-10 cursor-pointer disabled:cursor-default"
      />
      <button
        type="button"
        onClick={() => go(1)}
        disabled={index === last}
        aria-label={tr("Écran suivant")}
        className="absolute inset-y-0 right-0 w-2/3 z-10 cursor-pointer disabled:hidden"
      />

      <div
        key={index}
        aria-live="polite"
        className="shiori-card-enter relative flex-1 flex flex-col items-center justify-center text-center gap-5"
      >
        {slides[index]}
      </div>
    </div>,
    document.body
  );
}
