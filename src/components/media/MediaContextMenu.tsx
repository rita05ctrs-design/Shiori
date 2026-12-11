"use client";

import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUpRight,
  BookmarkPlus,
  Edit3,
  Heart,
  Play,
  Plus,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { cn, formatScore, getDisplayTitle, STATUS_CONFIG } from "@/lib/utils";
import type { LibraryEntry, MediaItem, MediaType } from "@/types/media";

function extractMediaMeta(item: MediaItem | LibraryEntry): {
  id: number;
  type: MediaType;
  title: string;
  cover: string;
  year: number | null;
  score: number | null;
  totalUnits: number | null;
  mediaItem: MediaItem | null;
} {
  if ("mediaId" in item) {
    return {
      id: item.mediaId,
      type: item.type,
      title: item.title,
      cover: item.coverImage,
      year: item.seasonYear ?? null,
      score: item.averageScore ?? null,
      totalUnits: item.totalUnits ?? null,
      mediaItem: null,
    };
  }
  return {
    id: item.id,
    type: item.type,
    title: getDisplayTitle(item),
    cover: item.coverImage.large || item.coverImage.extraLarge,
    year: item.seasonYear ?? item.startYear ?? null,
    score: item.averageScore ?? null,
    totalUnits: item.type === "MANGA" ? item.chapters : item.episodes,
    mediaItem: item,
  };
}

export function MediaContextMenu() {
  const router = useRouter();
  const {
    contextMenuMedia,
    closeContextMenu,
    getEntry,
    quickAdd,
    incrementProgress,
    openQuickEdit,
    toggleFavorite,
    removeEntry,
    toast,
  } = useShiori();
  const { t, tr, tStatus } = useTranslation();

  // Close on Escape & lock background scroll while menu is open
  useEffect(() => {
    if (!contextMenuMedia) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeContextMenu();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenuMedia, closeContextMenu]);

  if (!contextMenuMedia || typeof document === "undefined") return null;

  const meta = extractMediaMeta(contextMenuMedia);
  const entry = getEntry(meta.id);
  const statusCfg = entry ? STATUS_CONFIG[entry.status] : null;
  const unitLabel = meta.type === "MANGA" ? t("common.chShort") : t("common.epShort");
  const atCap = Boolean(
    entry && (entry.totalUnits ?? meta.totalUnits) && entry.progress >= (entry.totalUnits ?? meta.totalUnits ?? 0)
  );

  const handleOpenDetail = () => {
    closeContextMenu();
    router.push(`/media/${meta.id}`);
  };

  const handleShare = async () => {
    const shareUrl =
      typeof window !== "undefined" ? `${window.location.origin}/media/${meta.id}` : `/media/${meta.id}`;
    closeContextMenu();
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: meta.title, url: shareUrl });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        toast({ title: tr("Copié !"), description: meta.title, variant: "success" });
      }
    } catch {
      // User dismissed native share sheet
    }
  };

  return createPortal(
    <AnimatePresence>
      <motion.div
        key="shiori-media-context-menu"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        onClick={(e) => {
          if (e.target === e.currentTarget) closeContextMenu();
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="fixed inset-0 z-[210] flex items-end sm:items-center justify-center p-3.5 sm:p-5 bg-black/72 backdrop-blur-md select-none"
        role="dialog"
        aria-modal="true"
        aria-label={meta.title}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 12 }}
          transition={{ type: "spring", stiffness: 420, damping: 32 }}
          className="w-full max-w-sm space-y-2.5 pb-[env(safe-area-inset-bottom)]"
        >
          {/* Apple iOS-Style Preview Card */}
          <button
            type="button"
            onClick={handleOpenDetail}
            className="w-full text-left rounded-2xl bg-[#11131D]/95 border border-white/[0.15] p-3.5 flex items-center gap-3.5 shadow-[0_24px_64px_rgba(0,0,0,0.85)] hover:border-white/[0.25] transition-colors cursor-pointer"
          >
            <img
              src={meta.cover}
              alt={meta.title}
              className="w-14 h-20 rounded-xl object-cover border border-white/[0.15] shrink-0 shadow-lg"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-sm font-bold text-white line-clamp-2 leading-snug">
                {meta.title}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[#9A9EAE]">
                <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-[#D2D5E0]">
                  {meta.type === "MANGA" ? t("common.manga") : t("common.anime")}
                </span>
                {meta.year && <span>{meta.year}</span>}
                {meta.score && (
                  <span className="inline-flex items-center gap-0.5 text-[#F0B95B]">
                    <Star className="w-3 h-3 fill-[#F0B95B]" />
                    {formatScore(meta.score)}
                  </span>
                )}
              </div>
              {entry && statusCfg && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border bg-black/40 text-[10.5px] font-semibold",
                      statusCfg.border,
                      statusCfg.color
                    )}
                  >
                    <span className={cn("w-1.5 h-1.5 rounded-full", statusCfg.dot)} />
                    <span>{tStatus(entry.status, entry.type)}</span>
                    {entry.progress > 0 && (
                      <span className="font-mono opacity-85">
                        · {unitLabel} {entry.progress}
                        {entry.totalUnits ? `/${entry.totalUnits}` : ""}
                      </span>
                    )}
                  </span>
                </div>
              )}
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#8E93A6] shrink-0" />
          </button>

          {/* Grouped iOS-style Action Menu */}
          <div className="rounded-2xl bg-[#11131D]/95 border border-white/[0.14] divide-y divide-white/[0.07] overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
            <button
              type="button"
              onClick={handleOpenDetail}
              className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-white hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors cursor-pointer"
            >
              <span>{tr("Voir la fiche")}</span>
              <ArrowUpRight className="w-4 h-4 text-accent-soft" />
            </button>

            {entry ? (
              <>
                {!atCap && (
                  <button
                    type="button"
                    onClick={() => {
                      incrementProgress(meta.id, 1);
                      closeContextMenu();
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-emerald-300 hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors cursor-pointer"
                  >
                    <span>
                      +1 {meta.type === "MANGA" ? t("common.chShort") : t("common.epShort")} (
                      {entry.progress + 1}
                      {entry.totalUnits ? `/${entry.totalUnits}` : ""})
                    </span>
                    <Plus className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    closeContextMenu();
                    openQuickEdit(contextMenuMedia);
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-white hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors cursor-pointer"
                >
                  <span>{tr("Modifier / Noter")}</span>
                  <Edit3 className="w-4 h-4 text-[#B8BCCB]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toggleFavorite(meta.id);
                    closeContextMenu();
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-white hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors cursor-pointer"
                >
                  <span>
                    {entry.isFavorite ? tr("Retirer des favoris") : tr("Coup de cœur")}
                  </span>
                  <Heart
                    className={cn(
                      "w-4 h-4",
                      entry.isFavorite ? "text-rose-400 fill-rose-400" : "text-rose-300"
                    )}
                  />
                </button>
              </>
            ) : (
              <>
                {meta.mediaItem && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (meta.mediaItem) quickAdd(meta.mediaItem, "WATCHING");
                        closeContextMenu();
                      }}
                      className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-sky-300 hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors cursor-pointer"
                    >
                      <span>{tStatus("WATCHING", meta.type)}</span>
                      <Play className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (meta.mediaItem) quickAdd(meta.mediaItem, "PLAN_TO_WATCH");
                        closeContextMenu();
                      }}
                      className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-violet-300 hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors cursor-pointer"
                    >
                      <span>{tStatus("PLAN_TO_WATCH", meta.type)}</span>
                      <BookmarkPlus className="w-4 h-4" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    closeContextMenu();
                    openQuickEdit(contextMenuMedia);
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-white hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors cursor-pointer"
                >
                  <span>{tr("Ajouter à ma bibliothèque")}</span>
                  <Plus className="w-4 h-4 text-accent-soft" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => void handleShare()}
              className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-[#D6D9E6] hover:bg-white/[0.06] active:bg-white/[0.1] transition-colors cursor-pointer"
            >
              <span>{tr("Partager")}</span>
              <Share2 className="w-4 h-4 text-[#9A9EAE]" />
            </button>

            {entry && (
              <button
                type="button"
                onClick={() => {
                  removeEntry(meta.id);
                  closeContextMenu();
                }}
                className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-rose-400 hover:bg-rose-500/10 active:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <span>{tr("Retirer de ma liste")}</span>
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Bottom Dismiss Pill */}
          <button
            type="button"
            onClick={closeContextMenu}
            className="w-full py-3 rounded-2xl bg-[#11131D]/95 hover:bg-[#191C2A] border border-white/[0.14] text-sm font-semibold text-white transition-colors cursor-pointer shadow-lg"
          >
            {t("common.close")}
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}
