"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence, useDragControls } from "framer-motion";
import {
  ArrowUpRight,
  BookmarkPlus,
  CheckCircle2,
  Edit3,
  Heart,
  PauseCircle,
  Play,
  Plus,
  Share2,
  Star,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { closeContextMenu, useContextMenu } from "@/hooks/useContextMenu";
import { track } from "@/lib/track";
import { useTranslation } from "@/hooks/useTranslation";
import { cn, formatScore, getDisplayTitle, STATUS_CONFIG } from "@/lib/utils";
import type { LibraryEntry, LibraryStatus, MediaItem, MediaType } from "@/types/media";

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

const STATUS_ITEMS: { id: LibraryStatus; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "WATCHING", icon: Play },
  { id: "PLAN_TO_WATCH", icon: BookmarkPlus },
  { id: "COMPLETED", icon: CheckCircle2 },
  { id: "ON_HOLD", icon: PauseCircle },
  { id: "DROPPED", icon: XCircle },
];

const EDGE_GAP = 10;
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const EASE_DRAWER = [0.32, 0.72, 0, 1] as const;

function MenuRow({
  icon: Icon,
  label,
  onSelect,
  iconClassName,
  danger = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onSelect: () => void;
  iconClassName?: string;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={cn(
        "w-full h-10 pointer-coarse:h-12 px-2.5 rounded-lg flex items-center gap-3 text-[13.5px] pointer-coarse:text-[15px] font-medium text-left outline-none cursor-pointer",
        danger
          ? "text-rose-400 hover:bg-rose-500/14 focus-visible:bg-rose-500/14 active:bg-rose-500/22"
          : "text-[#ECEDF3] hover:bg-white/[0.08] focus-visible:bg-white/[0.08] active:bg-white/[0.13]"
      )}
    >
      <Icon className={cn("w-4 h-4 shrink-0", danger ? "" : "text-[#9A9FB2]", iconClassName)} />
      <span className="truncate">{label}</span>
    </button>
  );
}

function ContextMenuPanel({
  media,
  point,
}: {
  media: MediaItem | LibraryEntry;
  point: { x: number; y: number } | null;
}) {
  const router = useRouter();
  const { getEntry, upsertEntry, incrementProgress, openQuickEdit, toggleFavorite, removeEntry, toast } =
    useShiori();
  const { t, tr, tStatus } = useTranslation();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dragControls = useDragControls();
  // Mouse: a menu where the click happened. Touch: a sheet within thumb reach.
  const [anchored] = useState(
    () => point !== null && window.matchMedia("(pointer: fine)").matches
  );

  const [openedAt] = useState(() => performance.now());

  const meta = extractMediaMeta(media);
  const entry = getEntry(meta.id);
  const total = entry?.totalUnits ?? meta.totalUnits;
  const atCap = Boolean(entry && total && entry.progress >= total);
  const unitLabel = meta.type === "MANGA" ? t("common.chShort") : t("common.epShort");

  // Place the panel before the first paint, growing from the pointer even when pushed off an edge
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || !anchored || !point) return;
    const { offsetWidth: w, offsetHeight: h } = panel;
    const fitsRight = point.x + w + EDGE_GAP <= window.innerWidth;
    const left = Math.max(EDGE_GAP, fitsRight ? point.x : point.x - w);
    const top = Math.max(EDGE_GAP, Math.min(point.y, window.innerHeight - h - EDGE_GAP));
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    panel.style.transformOrigin = `${point.x - left}px ${point.y - top}px`;
  }, [anchored, point]);

  useEffect(() => {
    const panel = panelRef.current;
    const previous = document.activeElement as HTMLElement | null;
    panel?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Tab") {
        e.preventDefault();
        closeContextMenu();
        return;
      }
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!step || !panel) return;
      e.preventDefault();
      const items = [...panel.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next = current === -1 ? (step === 1 ? 0 : -1) : (current + step) % items.length;
      items.at(next)?.focus({ preventScroll: true });
    };
    // The page holds still under the open menu, which stays next to its poster (Ctrl + wheel still zooms)
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel);
      // Leave focus alone when an action already moved it, such as opening the editor
      const active = document.activeElement;
      if (!active || active === document.body || panel?.contains(active)) {
        previous?.focus({ preventScroll: true });
      }
    };
  }, []);

  const run = (action: () => void) => () => {
    closeContextMenu();
    action();
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/media/${meta.id}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: meta.title, url: shareUrl });
        track("share");
        return;
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        track("share");
        toast({ title: tr("Copié !"), description: meta.title, variant: "success" });
      }
    } catch {
      // User dismissed native share sheet
    }
  };

  const motionProps = anchored
    ? {
        initial: { opacity: 0, scale: 0.92 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.97, transition: { duration: 0.11, ease: EASE_OUT } },
        transition: { duration: 0.2, ease: EASE_OUT },
      }
    : {
        initial: { y: "100%" },
        animate: { y: 0 },
        exit: { y: "100%", transition: { duration: 0.22, ease: EASE_DRAWER } },
        transition: { duration: 0.36, ease: EASE_DRAWER },
        drag: "y" as const,
        dragControls,
        dragListener: false,
        dragConstraints: { top: 0, bottom: 0 },
        dragElastic: { top: 0, bottom: 1 },
        onDragEnd: (_: unknown, info: { offset: { y: number }; velocity: { y: number } }) => {
          if (info.offset.y > 90 || info.velocity.y > 450) closeContextMenu();
        },
      };

  return (
    <div
      className="fixed inset-0 z-[210] touch-none select-none"
      onClickCapture={(e) => {
        // Lifting the finger that opened the sheet can still click whatever is now under it
        if (!anchored && performance.now() - openedAt < 300) e.stopPropagation();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!anchored || e.target !== e.currentTarget.firstElementChild) return;
        // Right-clicking another poster moves the menu there, as on a desktop
        const below = document
          .elementsFromPoint(e.clientX, e.clientY)
          .find((el) => !e.currentTarget.contains(el));
        closeContextMenu();
        below?.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            clientX: e.clientX,
            clientY: e.clientY,
          })
        );
      }}
    >
      <motion.div
        aria-hidden="true"
        onClick={closeContextMenu}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: anchored ? 0.12 : 0.24 }}
        className={cn("absolute inset-0", anchored ? "bg-black/25" : "bg-black/60")}
      />

      <motion.div
        ref={panelRef}
        role="menu"
        aria-label={meta.title}
        tabIndex={-1}
        {...motionProps}
        className={cn(
          "absolute bg-surface-solid border-white/[0.12] outline-none",
          anchored
            ? "w-[332px] max-w-[calc(100vw-20px)] rounded-2xl border p-1.5 shadow-[0_18px_48px_-8px_rgba(0,0,0,0.75)]"
            : "inset-x-0 bottom-0 mx-auto max-w-lg rounded-t-3xl border-t px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-18px_48px_rgba(0,0,0,0.6)] after:absolute after:inset-x-0 after:top-full after:h-screen after:bg-surface-solid"
        )}
      >
        <div
          onPointerDown={anchored ? undefined : (e) => dragControls.start(e)}
          className={anchored ? "p-1.5" : "px-1.5 pt-2.5 pb-3"}
        >
          {!anchored && <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-white/25" />}
          <div className="flex items-center gap-3">
            <img
              src={meta.cover}
              alt=""
              draggable={false}
              className="w-11 h-16 rounded-lg object-cover bg-white/[0.06] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white line-clamp-2 leading-snug">
                {meta.title}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-[#A6AAB8]">
                <span>{meta.type === "MANGA" ? t("common.manga") : t("common.anime")}</span>
                {meta.year && <span>· {meta.year}</span>}
                {meta.score && (
                  <span className="inline-flex items-center gap-1 text-[#F0B95B]">
                    <Star className="w-3 h-3 fill-current" />
                    {formatScore(meta.score)}
                  </span>
                )}
              </p>
            </div>
            {!anchored && (
              <button
                type="button"
                onClick={closeContextMenu}
                onPointerDown={(e) => e.stopPropagation()}
                aria-label={t("common.close")}
                className="self-start w-9 h-9 rounded-full bg-white/[0.08] active:bg-white/[0.16] flex items-center justify-center text-[#C2C6D4] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {entry && !atCap && (
            <div className="mt-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-[#A6AAB8] tabular-nums">
                  <span className="capitalize">{unitLabel}</span>{" "}
                  <span className="font-semibold text-white">{entry.progress}</span>
                  {total ? ` / ${total}` : ""}
                </p>
                {total ? (
                  <div className="mt-1.5 h-1 rounded-full bg-white/[0.1] overflow-hidden">
                    <div
                      className="shiori-progress-fill h-full origin-left rounded-full bg-emerald-400"
                      style={{ transform: `scaleX(${entry.progress / total})` }}
                    />
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                role="menuitem"
                aria-label={`+1 ${unitLabel}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  // Stays open to catch up several in a row, except on the last one
                  if (total && entry.progress + 1 >= total) closeContextMenu();
                  incrementProgress(meta.id, 1);
                }}
                className="h-8 pointer-coarse:h-10 px-3.5 rounded-full bg-emerald-400/15 hover:bg-emerald-400/25 focus-visible:bg-emerald-400/25 active:scale-95 transition-transform duration-100 text-[13px] font-semibold text-emerald-300 outline-none cursor-pointer"
              >
                +1
              </button>
            </div>
          )}
        </div>

        {(entry || meta.mediaItem) && (
          <div className="grid grid-cols-5 gap-1 pb-1.5 border-b border-white/[0.08]">
            {STATUS_ITEMS.map(({ id, icon: Icon }) => {
              const active = entry?.status === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  title={tStatus(id, meta.type)}
                  onClick={run(() => {
                    if (!active) upsertEntry(entry ?? media, { status: id });
                  })}
                  className={cn(
                    "min-w-0 h-[52px] pointer-coarse:h-14 px-0.5 rounded-lg flex flex-col items-center justify-center gap-1 text-[10px] font-medium outline-none cursor-pointer",
                    active
                      ? cn(STATUS_CONFIG[id].bg, STATUS_CONFIG[id].color)
                      : "text-[#A6AAB8] hover:bg-white/[0.08] hover:text-white focus-visible:bg-white/[0.08] focus-visible:text-white active:bg-white/[0.13]"
                  )}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="max-w-full truncate">{tStatus(id, meta.type)}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="pt-1.5">
          <MenuRow
            icon={ArrowUpRight}
            label={tr("Voir la fiche")}
            onSelect={run(() => router.push(`/media/${meta.id}`))}
          />
          <MenuRow
            icon={entry ? Edit3 : Plus}
            label={entry ? tr("Modifier / Noter") : tr("Ajouter à ma bibliothèque")}
            onSelect={run(() => openQuickEdit(media))}
          />
          {entry && (
            <MenuRow
              icon={Heart}
              label={entry.isFavorite ? tr("Retirer des favoris") : tr("Coup de cœur")}
              iconClassName={entry.isFavorite ? "text-rose-400 fill-rose-400" : undefined}
              onSelect={run(() => toggleFavorite(meta.id))}
            />
          )}
          <MenuRow icon={Share2} label={tr("Partager")} onSelect={run(() => void handleShare())} />
          {entry && (
            <div className="mt-1.5 pt-1.5 border-t border-white/[0.08]">
              <MenuRow
                danger
                icon={Trash2}
                label={tr("Retirer de ma liste")}
                onSelect={run(() => removeEntry(meta.id))}
              />
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export function MediaContextMenu() {
  const menu = useContextMenu();
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {menu && <ContextMenuPanel key={menu.id} media={menu.media} point={menu.point} />}
    </AnimatePresence>,
    document.body
  );
}
