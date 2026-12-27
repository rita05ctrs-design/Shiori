"use client";

import React, { useEffect, useState } from "react";
import { Eye, EyeOff, ThumbsDown, ThumbsUp } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import type { MediaOpinions } from "@/lib/media-opinions";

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
    const controller = new AbortController();
    fetch(`/api/media-opinions?id=${mediaId}&lang=${lang}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((json) => setResult({ key, data: json?.data ?? null }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, data: null, failed: true });
      });
    return () => controller.abort();
  }, [mediaId, lang, key]);

  const loading = result?.key !== key;
  const data = loading ? null : result.data;
  const showSpoiler = spoilerFor === key;

  return (
    <section className="rounded-2xl card-surface p-4 sm:p-6" aria-busy={loading}>
      <h2 className="text-lg font-bold text-white">{tr("Ce que les gens en pensent")}</h2>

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
          <p className="mt-3 text-[15px] text-[#E6E4DD] leading-relaxed">{data.verdict}</p>

          <div className="mt-5 grid sm:grid-cols-2 gap-5">
            {[
              { title: tr("Ce qui plaît"), items: data.liked, Icon: ThumbsUp, color: "text-emerald-400" },
              { title: tr("Ce qui plaît moins"), items: data.disliked, Icon: ThumbsDown, color: "text-rose-400" },
            ].map(
              ({ title, items, Icon, color }) =>
                items.length > 0 && (
                  <div key={title}>
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Icon className={`w-4 h-4 ${color}`} aria-hidden="true" />
                      {title}
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-sm text-[#B8BCCB] leading-relaxed list-disc pl-5 marker:text-[#5E6377]">
                      {items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )
            )}
          </div>

          <dl className="mt-5 pt-4 border-t border-white/[0.07] space-y-2 text-sm leading-relaxed">
            {[
              [tr("Regarde-le si"), data.watchIf],
              [tr("Passe ton chemin si"), data.skipIf],
            ].map(
              ([label, text]) =>
                text && (
                  <div key={label}>
                    <dt className="inline font-semibold text-white">{label} : </dt>
                    <dd className="inline text-[#B8BCCB]">{text}</dd>
                  </div>
                )
            )}
          </dl>

          {data.spoiler && (
            <div className="mt-4">
              <button
                type="button"
                aria-expanded={showSpoiler}
                onClick={() => setSpoilerFor(showSpoiler ? null : key)}
                className="inline-flex items-center gap-2 min-h-10 px-4 rounded-full bg-amber-500/12 hover:bg-amber-500/20 border border-amber-400/35 text-xs font-semibold text-amber-200 transition-colors cursor-pointer"
              >
                {showSpoiler ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showSpoiler ? tr("Masquer les spoilers") : tr("Lire les avis avec spoilers")}
              </button>
              {showSpoiler && (
                <p className="mt-3 text-sm text-[#E6E4DD] leading-relaxed">{data.spoiler}</p>
              )}
            </div>
          )}

          <p className="mt-4 text-xs text-[#858A9E]">
            {tr(
              data.commentCount > 0
                ? "Résumé écrit par une IA d'après {count} avis et commentaires"
                : "Résumé écrit par une IA d'après {count} avis",
              { count: data.malCount + data.anilistCount + data.commentCount }
            )}
            {" : "}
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
