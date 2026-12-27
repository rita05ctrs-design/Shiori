"use client";

import React, { useMemo } from "react";
import { Minus, Plus } from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { computePersonalMatch } from "@/lib/personal-match";
import type { MediaDetail } from "@/types/media";

/** Will this user like it, judging by their own library, ratings and favorites. */
export function PersonalMatchSection({ media }: { media: MediaDetail }) {
  const { library, hydrated } = useShiori();
  const { tr, tGenre } = useTranslation();
  const own = library.find((entry) => entry.mediaId === media.id);
  const match = useMemo(() => {
    const average = media.averageScore && media.averageScore > 10 ? media.averageScore / 10 : media.averageScore;
    return computePersonalMatch(library, {
      id: media.id,
      genres: media.genres,
      closeIds: [...media.relations.map((r) => r.media.id), ...media.recommendations.map((r) => r.id)],
      communityScore: media.malScore ?? average,
    });
  }, [library, media]);

  // Already judged by the user: nothing left to guess
  if (!hydrated || own?.score || own?.isFavorite) return null;

  const label = !match
    ? null
    : match.percent >= 80
      ? { text: "Tu vas sûrement adorer", color: "text-emerald-400" }
      : match.percent >= 68
        ? { text: "Tu devrais aimer", color: "text-emerald-400" }
        : match.percent >= 55
          ? { text: "Ça peut te plaire", color: "text-amber-300" }
          : { text: "Pas trop ton style", color: "text-rose-400" };
  const names = (genres: string[]) => genres.map((g) => tGenre(g)).join(", ");

  return (
    <section className="rounded-2xl card-surface p-4 sm:p-6">
      <h2 className="text-lg font-bold text-white">{tr("Est-ce que tu vas aimer ?")}</h2>
      {!match || !label ? (
        <p className="mt-2 text-sm text-[#9A9EAE]">
          {tr("Note ou ajoute en favori quelques titres que tu as vus, et Shiori te dira si celui-ci est fait pour toi.")}
        </p>
      ) : (
        <div className="mt-3 flex items-center gap-4 sm:gap-6">
          <p className="text-4xl sm:text-5xl font-bold text-white tabular-nums shrink-0">{match.percent} %</p>
          <div className="min-w-0">
            <p className={`text-base sm:text-lg font-bold ${label.color}`}>{tr(label.text)}</p>
            <ul className="mt-1 space-y-1 text-sm text-[#D5D8E3] leading-snug">
              {match.closeTo && (
                <li className="flex gap-2">
                  <Plus className="w-4 h-4 mt-px shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>{tr("Proche de {title}, que tu as adoré", { title: match.closeTo })}</span>
                </li>
              )}
              {match.lovedGenres.length > 0 && (
                <li className="flex gap-2">
                  <Plus className="w-4 h-4 mt-px shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>{tr("Tu aimes ce genre : {genres}", { genres: names(match.lovedGenres) })}</span>
                </li>
              )}
              {match.weakGenres.length > 0 && (
                <li className="flex gap-2">
                  <Minus className="w-4 h-4 mt-px shrink-0 text-rose-400" aria-hidden="true" />
                  <span>{tr("Tu accroches moins à : {genres}", { genres: names(match.weakGenres) })}</span>
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
