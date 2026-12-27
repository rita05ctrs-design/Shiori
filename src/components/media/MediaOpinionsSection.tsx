"use client";

import React, { useEffect, useState } from "react";
import { Eye, EyeOff, Minus, Plus } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { requestOpinions, type MediaOpinions } from "@/lib/media-opinions";

/** What viewers think of an anime, without spoilers unless asked for. */
export function MediaOpinionsSection({ mediaId }: { mediaId: number }) {
  const { tr, lang } = useTranslation();
  const key = `${mediaId}:${lang}`;
  const [result, setResult] = useState<{
    key: string;
    data: MediaOpinions | null;
    failed?: boolean;
  } | null>(null);
  const [spoilerFor, setSpoilerFor] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    requestOpinions(mediaId, lang)
      .then((data) => active && setResult({ key, data }))
      .catch(() => active && setResult({ key, data: null, failed: true }));
    return () => {
      active = false;
    };
  }, [mediaId, lang, key]);

  const loading = result?.key !== key;
  const data = loading ? null : result.data;
  // The answer follows everyone's rating, so it never contradicts the score shown on the page
  const answer =
    data?.average && data.average >= 7.5
      ? { label: "Oui, il vaut le coup", color: "text-emerald-400" }
      : data?.average && data.average < 6.5
        ? { label: "Plutôt non", color: "text-rose-400" }
        : { label: "Ça dépend de tes goûts", color: "text-amber-300" };
  const showSpoiler = spoilerFor === key;

  return (
    <section className="rounded-2xl card-surface p-4 sm:p-6" aria-busy={loading}>
      <h2 className="text-lg font-bold text-white">{tr("Faut-il le regarder ?")}</h2>

      {!loading && !data ? (
        <p className="mt-3 text-sm text-[#9A9EAE]">
          {result.failed
            ? tr("Le résumé n'est pas disponible pour le moment. Réessaie un peu plus tard.")
            : tr("Il n'y a pas encore assez d'avis sur cet animé pour en faire un résumé.")}
        </p>
      ) : !data ? (
        <div className="mt-4 space-y-2.5 animate-pulse" aria-hidden="true">
          <div className="h-4 rounded bg-white/[0.07]" />
          <div className="h-4 rounded bg-white/[0.07] w-11/12" />
          <div className="h-4 rounded bg-white/[0.07] w-2/3" />
        </div>
      ) : (
        <>
          <p className={`mt-3 text-xl font-bold ${answer.color}`}>{tr(answer.label)}</p>
          <p className="mt-1.5 text-base sm:text-[17px] font-medium text-white leading-snug text-pretty max-w-[65ch]">{data.verdict}</p>

          <div className="mt-5 grid sm:grid-cols-2 gap-x-8 gap-y-5">
            {[
              { title: tr("Pour"), items: data.liked.slice(0, 3), Icon: Plus, color: "text-emerald-400" },
              { title: tr("Contre"), items: data.disliked.slice(0, 2), Icon: Minus, color: "text-rose-400" },
            ].map(
              ({ title, items, Icon, color }) =>
                items.length > 0 && (
                  <div key={title}>
                    <h3 className={`text-sm font-semibold ${color}`}>{title}</h3>
                    <ul className="mt-2 space-y-2 text-sm text-[#D5D8E3] leading-snug">
                      {items.map((item) => (
                        <li key={item} className="flex gap-2.5">
                          <Icon className={`w-4 h-4 mt-px shrink-0 ${color}`} aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
            )}
          </div>

          {data.forYou && (
            <p className="mt-5 text-sm text-[#D5D8E3] leading-snug">
              <span className="font-semibold text-white">{tr("Fait pour toi si tu aimes")}</span>{" "}
              {data.forYou}
            </p>
          )}

          {data.spoiler && (
            <div className="mt-4">
              <button
                type="button"
                aria-expanded={showSpoiler}
                onClick={() => setSpoilerFor(showSpoiler ? null : key)}
                className="inline-flex items-center gap-2 min-h-10 px-4 rounded-full bg-amber-500/12 hover:bg-amber-500/20 border border-amber-400/35 text-xs font-semibold text-amber-200 transition-colors cursor-pointer"
              >
                {showSpoiler ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showSpoiler ? tr("Masquer les spoilers") : tr("Voir avec spoilers")}
              </button>
              {showSpoiler && (
                <p className="mt-3 text-sm text-[#E6E4DD] leading-relaxed">{data.spoiler}</p>
              )}
            </div>
          )}

          <p className="mt-4 text-xs text-[#858A9E]">
            {tr("Résumé IA de {count} avis", {
              count: data.malCount + data.anilistCount + data.commentCount,
            })}
            {data.commentCount > 0 && ` · ${tr("Peut contenir de légers spoilers")}`}
            {" · "}
            {data.malCount > 0 && (
              <>
                <a
                  href={`https://myanimelist.net/anime/${data.idMal}/_/reviews`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2 hover:text-white"
                >
                  MyAnimeList
                </a>
                {data.anilistCount + data.commentCount > 0 && ", "}
              </>
            )}
            {data.anilistCount + data.commentCount > 0 && (
              <a
                href={`https://anilist.co/anime/${mediaId}/_/${data.commentCount > 0 ? "social" : "reviews"}`}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-white"
              >
                AniList
              </a>
            )}
          </p>
        </>
      )}
    </section>
  );
}
