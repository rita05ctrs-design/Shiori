"use client";

import React from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  Info,
  AlertTriangle,
  X,
  Sparkles,
  Bookmark,
  RotateCcw,
} from "lucide-react";
import { useShiori, useShioriOverlays } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { cn, STATUS_CONFIG } from "@/lib/utils";
import { CINEMA_EASE } from "@/components/motion/MotionPrimitives";

/** Finished title: the only celebration of the site, launched from the poster. */
const BURST = [
  { x: -46, y: -52, size: 7, color: "var(--shiori-accent)" },
  { x: -8, y: -78, size: 6, color: "#F0B95B" },
  { x: 38, y: -66, size: 7, color: "#34D399" },
  { x: 86, y: -48, size: 5, color: "#38BDF8" },
  { x: 118, y: -18, size: 6, color: "#F0B95B" },
  { x: 70, y: 30, size: 5, color: "#A78BFA" },
  { x: 22, y: 50, size: 6, color: "var(--shiori-accent-hover)" },
  { x: -34, y: 38, size: 5, color: "#F0B95B" },
];

function FinishedBurst() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-9 top-1/2 z-20">
      <motion.span
        initial={{ opacity: 0.8, scale: 0.4 }}
        animate={{ opacity: 0, scale: 2.4 }}
        transition={{ duration: 0.7, delay: 0.12, ease: CINEMA_EASE }}
        className="absolute -left-10 -top-10 w-20 h-20 rounded-full border-2 border-[#F0B95B]"
      />
      {BURST.map((p, i) => (
        <motion.span
          key={i}
          initial={{ opacity: 0, x: 0, y: 0, scale: 0.5 }}
          animate={{ opacity: [0, 1, 1, 0], x: p.x, y: p.y, scale: 1 }}
          transition={{ duration: 0.9, delay: 0.12 + i * 0.03, ease: CINEMA_EASE }}
          style={{ width: p.size, height: p.size, backgroundColor: p.color }}
          className="absolute rounded-full"
        />
      ))}
    </div>
  );
}

export function ToastContainer() {
  const { dismissToast } = useShiori();
  const { toasts } = useShioriOverlays();
  const { tr, tStatus } = useTranslation();

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-20 right-3 sm:right-6 z-[95] flex flex-col gap-3 pointer-events-none max-w-[390px] w-[calc(100vw-1.5rem)]">
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => {
          const statusCfg = t.status ? STATUS_CONFIG[t.status] : null;
          const isRichMedia = Boolean(t.coverImage);

          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 40, y: 10, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 32, scale: 0.94 }}
              transition={{ type: "spring", stiffness: 380, damping: 28, mass: 0.85 }}
              className="pointer-events-auto relative"
            >
              {t.celebrate && <FinishedBurst />}
              <div
                className={cn(
                  "relative overflow-hidden rounded-2xl backdrop-blur-2xl border shadow-[0_24px_60px_rgba(0,0,0,0.75)]",
                t.celebrate
                  ? "bg-gradient-to-br from-[#191522]/96 via-[#12141F]/96 to-[#1A1015]/96 border-accent/35"
                  : "bg-[#131622]/95 border-white/[0.12]"
              )}
            >
              {/* Soft celebratory top sheen */}
              {t.celebrate && (
                <motion.div
                  aria-hidden="true"
                  initial={{ x: "-110%" }}
                  animate={{ x: "140%" }}
                  transition={{ duration: 0.95, ease: CINEMA_EASE }}
                  className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/[0.1] to-transparent skew-x-[-20deg]"
                />
              )}

              <div className="p-3.5 flex items-center gap-3.5 relative z-10">
                {/* Rich Poster Thumbnail with Animated Shiori Ribbon Drop */}
                {isRichMedia ? (
                  <div className="relative shrink-0">
                    <motion.div
                      initial={{ scale: 0.78, rotate: -4 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", stiffness: 360, damping: 20 }}
                      className="relative w-11 h-[62px] rounded-xl overflow-hidden border border-white/20 shadow-lg"
                    >
                      <img
                        src={t.coverImage}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                    </motion.div>

                    {/* Animated Shiori Silk Bookmark Seal dropping onto the poster */}
                    <motion.div
                      initial={{ y: -14, scale: 0.4, opacity: 0 }}
                      animate={{ y: 0, scale: 1, opacity: 1 }}
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 18,
                        delay: 0.08,
                      }}
                      className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-gradient-to-br from-accent-hover to-accent-deep border border-white/30 flex items-center justify-center shadow-[0_0_16px_rgb(var(--shiori-accent-rgb)/0.8)]"
                    >
                      <Bookmark className="w-3 h-3 text-white fill-white" />
                    </motion.div>

                  </div>
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.09] flex items-center justify-center shrink-0">
                    {t.variant === "success" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : t.variant === "warning" ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                    ) : t.variant === "info" ? (
                      <Info className="w-4 h-4 text-sky-400" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-accent-hover" />
                    )}
                  </div>
                )}

                {/* Copy */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-[13px] font-semibold text-white leading-tight">
                      {t.title}
                    </p>
                    {statusCfg && t.status && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-semibold",
                          statusCfg.bg,
                          statusCfg.border,
                          statusCfg.color
                        )}
                      >
                        <span className={cn("w-1.5 h-1.5 rounded-full", statusCfg.dot)} />
                        {tStatus(t.status, "ANIME")}
                      </span>
                    )}
                  </div>
                  {t.description && (
                    <p className="text-xs text-[#A5A9BB] mt-1 leading-snug line-clamp-1">
                      {t.description}
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center gap-2.5 flex-wrap">
                    {t.action && (
                      <button
                        type="button"
                        onClick={() => {
                          t.action?.onClick();
                          dismissToast(t.id);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent/20 hover:bg-accent border border-accent/45 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{t.action.label}</span>
                      </button>
                    )}
                    {isRichMedia && !t.action && (
                      <Link
                        href="/library"
                        onClick={() => dismissToast(t.id)}
                        className="inline-block text-[11px] font-medium text-[#FF8A8E] hover:text-white transition-colors"
                      >
                        {tr("Voir ma bibliothèque →")}
                      </Link>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label={tr("Fermer la notification")}
                  className="p-1.5 rounded-lg text-[#7D8296] hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer self-start"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Animated auto-dismiss hairline */}
              <motion.div
                initial={{ transform: "scaleX(1)" }}
                animate={{ transform: "scaleX(0)" }}
                transition={{ duration: (t.durationMs ?? 3400) / 1000, ease: "linear" }}
                style={{ transformOrigin: "left center" }}
                className={cn(
                  "h-[2px] w-full",
                  t.celebrate
                    ? "bg-gradient-to-r from-accent via-accent-hover to-[#F0B95B]"
                    : "bg-white/25"
                )}
              />
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
