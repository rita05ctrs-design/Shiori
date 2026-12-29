"use client";

import React, { useEffect, useState } from "react";
import { Eye, EyeOff, Minus, Plus } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { communityStats, requestOpinions, type MediaOpinions } from "@/lib/media-opinions";

/** What viewers think of an anime, without spoilers unless asked for. */
export function MediaOpinionsSection({
  mediaId,
  malScore,
  scores,
}: {
  mediaId: number;
  malScore?: number | null;
  /** The votes the page already has: shown at once, while the summary is being written */
  scores: { score: number; amount: number }[];
}) {
  const { tr, lang } = useTranslation();
  const key = `${mediaId}:${lang}`;
  const [result, setResult] = useState<{
    key: string;
    data: MediaOpinions | null;
    failed?: boolean;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [spoilerFor, setSpoilerFor] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    requestOpinions(mediaId, lang)
      .then((data) => active && setResult({ key, data }))
      .catch(() => active && setResult({ key, data: null, failed: true }));
    return () => {
      active = false;
    };
  }, [mediaId, lang, key, attempt]);

  const loading = result?.key !== key;
  const data = loading ? null : result.data;
  // The answer follows the community's rating, so it never contradicts the score shown on the page
  // Today's votes of the page rather than those of a summary written some time ago
  const stats = communityStats(scores, []) ?? data?.stats;
  const rating = malScore || data?.average || 0;
  const answer =
    rating >= 8
      ? { label: "Oui, la communauté adore", color: "text-emerald-400" }
      : rating >= 7
        ? { label: "Oui, si le genre te plaît", color: "text-emerald-400" }
        : rating >= 6
          ? { label: "Les avis sont partagés", color: "text-amber-300" }
          : { label: "Plutôt non", color: "text-rose-400" };
  const number = (value: number, digits = 0) =>
    value.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const figures = [
        malScore
          ? { value: number(malScore, 2), label: tr("sur 10 sur MyAnimeList") }
          : data?.average && { value: number(data.average, 1), label: tr("sur 10 sur AniList") },
        stats && { value: `${stats.liked} %`, label: tr("ont aimé") },
        data?.stats && { value: `${data.stats.dropped} %`, label: tr("ont abandonné") },
      ].filter((figure) => !!figure);
  const showSpoiler = spoilerFor === key;

  return (
    <section className="rounded-2xl card-surface p-4 sm:p-6" aria-busy={loading}>
      <h2 className="text-lg font-bold text-white">{tr("L'avis de la communauté")}</h2>

      {rating > 0 && <p className={`mt-3 text-xl font-bold ${answer.color}`}>{tr(answer.label)}</p>}
      {data && (
        <p className="mt-1.5 text-base sm:text-[17px] font-medium text-white leading-snug text-pretty max-w-[65ch]">{data.verdict}</p>
      )}

      {figures.length > 0 && (
        <dl className="mt-5 grid grid-cols-3 divide-x divide-white/[0.08] border-y border-white/[0.08] py-4">
          {figures.map(({ value, label }) => (
            <div key={label} className="flex flex-col-reverse justify-end px-3 first:pl-0 sm:px-5">
              <dt className="mt-1 text-xs text-[#9A9EAE] leading-snug">{label}</dt>
              <dd className="text-2xl sm:text-3xl font-bold text-white tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {stats && (
        <div className="mt-4">
          <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            <span className="bg-emerald-400" style={{ width: `${stats.liked}%` }} />
            <span className="bg-amber-300" style={{ width: `${stats.mixed}%` }} />
            <span className="bg-rose-400" style={{ width: `${stats.notLiked}%` }} />
          </div>
          <p className="mt-2 text-xs text-[#9A9EAE]">
            {tr("{mixed} % sont mitigés, {notLiked} % n'ont pas aimé ({votes} votes sur AniList)", {
              mixed: stats.mixed,
              notLiked: stats.notLiked,
              votes: number(stats.votes),
            })}
          </p>
        </div>
      )}

      {!loading && !data ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm text-[#9A9EAE]">
            {result.failed
              ? tr("Le résumé n'est pas disponible pour le moment. Réessaie un peu plus tard.")
              : tr("Il n'y a pas encore assez d'avis sur cet animé pour en faire un résumé.")}
          </p>
          {result.failed && (
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setAttempt((n) => n + 1);
              }}
              className="min-h-10 px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {tr("Réessayer")}
            </button>
          )}
        </div>
      ) : !data ? (
        <div className="mt-4 space-y-2.5 animate-pulse" aria-hidden="true">
          <div className="h-4 rounded bg-white/[0.07]" />
          <div className="h-4 rounded bg-white/[0.07] w-11/12" />
          <div className="h-4 rounded bg-white/[0.07] w-2/3" />
        </div>
      ) : (
        <>
          <div className="mt-5 grid sm:grid-cols-2 gap-x-8 gap-y-5">
            {[
              { title: tr("Ce que les gens adorent"), items: data.liked.slice(0, 3), Icon: Plus, color: "text-emerald-400" },
              { title: tr("Ce qu'ils reprochent"), items: data.disliked.slice(0, 2), Icon: Minus, color: "text-rose-400" },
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

          {data.quotes.length > 0 && (
            <div className="mt-6 grid sm:grid-cols-2 gap-3">
              {data.quotes.map((quote) => (
                <figure key={quote.url} className="flex flex-col rounded-xl bg-white/[0.04] p-4">
                  <blockquote className="text-sm text-white leading-relaxed text-pretty">
                    « {quote.text} »
                  </blockquote>
                  <figcaption className="mt-auto pt-3 text-xs text-[#9A9EAE]">
                    <a
                      href={quote.url}
                      target="_blank"
                      rel="noreferrer"
                      className="underline underline-offset-2 hover:text-white"
                    >
                      {quote.author}
                    </a>
                    {`, ${tr("a mis {score}/10", { score: quote.score.toLocaleString(lang) })}`}
                  </figcaption>
                </figure>
              ))}
            </div>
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
            {data.quotes.length > 0 && ` · ${tr("Citations traduites")}`}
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
