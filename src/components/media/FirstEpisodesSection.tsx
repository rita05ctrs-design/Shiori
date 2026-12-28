"use client";

import React, { useEffect, useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { requestFirstEpisodes, type FirstEpisodes } from "@/lib/first-episodes";

const MOODS = {
  loved: { label: "Très bien reçu", text: "text-emerald-400", dot: "bg-emerald-400" },
  mixed: { label: "Avis partagés", text: "text-amber-300", dot: "bg-amber-300" },
  cold: { label: "Accueil froid", text: "text-rose-400", dot: "bg-rose-400" },
};

/** How viewers received the first episodes of a new anime. Hidden without enough real reactions. */
export function FirstEpisodesSection({ mediaId, title }: { mediaId: number; title: string }) {
  const { tr, lang } = useTranslation();
  const key = `${mediaId}:${lang}`;
  const [result, setResult] = useState<{ key: string; data: FirstEpisodes | null } | null>(null);

  useEffect(() => {
    let active = true;
    requestFirstEpisodes(mediaId, title, lang)
      .then((data) => active && setResult({ key, data }))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mediaId, title, lang, key]);

  const data = result?.key === key ? result.data : null;
  if (!data) return null;

  return (
    <section className="rounded-2xl card-surface p-4 sm:p-6">
      <h2 className="text-lg font-bold text-white">{tr("Les premiers épisodes, vus par les gens")}</h2>
      <p className="mt-1.5 text-base sm:text-[17px] font-medium text-white leading-snug text-pretty max-w-[65ch]">
        {data.verdict}
      </p>
      <ol className="mt-4 divide-y divide-white/[0.08] border-t border-white/[0.08]">
        {data.episodes.map(({ number, mood, text }) => (
          <li key={number} className="grid sm:grid-cols-[9rem_1fr] gap-x-6 gap-y-1 py-3.5">
            <div>
              <h3 className="text-sm font-semibold text-white">{tr("Épisode {n}", { n: number })}</h3>
              <p className={`mt-0.5 flex items-center gap-1.5 text-xs font-medium ${MOODS[mood].text}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${MOODS[mood].dot}`} aria-hidden="true" />
                {tr(MOODS[mood].label)}
              </p>
            </div>
            <p className="text-sm text-[#D5D8E3] leading-snug text-pretty">{text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-1 text-xs text-[#858A9E]">
        {tr("Résumé IA de {count} avis", { count: data.episodes.reduce((sum, e) => sum + e.count, 0) })}
        {" · "}
        <a
          href={`https://anilist.co/anime/${mediaId}/_/social`}
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2 hover:text-white"
        >
          AniList
        </a>
      </p>
    </section>
  );
}
