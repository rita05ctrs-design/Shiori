"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Globe, Languages } from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { CONTENT_LANGUAGES, CONTENT_LANGUAGE_MAP } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LanguageQuickPopover() {
  const { contentLanguage, setContentLanguage } = useShiori();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [open]);

  const currentLang = CONTENT_LANGUAGE_MAP.get(contentLanguage) ?? CONTENT_LANGUAGES[0];

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`${t("nav.appLanguage")}: ${currentLang.label}`}
        aria-expanded={open}
        title={`${t("nav.appLanguage")} (${currentLang.label})`}
        className={cn(
          "h-8.5 sm:h-9 px-2 sm:px-2.5 rounded-full border inline-flex items-center justify-center gap-1 transition-[transform,background-color,border-color,color] duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer",
          open
            ? "bg-accent/20 border-accent/55 text-white"
            : "bg-white/[0.045] hover:bg-white/[0.09] border-white/[0.09] hover:border-white/[0.2] text-[#D2D6E4] hover:text-white"
        )}
      >
        <Globe className="w-3.5 h-3.5 text-accent-soft shrink-0" />
        <span className="font-mono text-[10.5px] sm:text-[11px] font-bold tracking-wider uppercase leading-none">
          {currentLang.code}
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            role="menu"
            aria-label={t("nav.appLanguage")}
            className="fixed inset-x-3 top-[calc(4rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2.5 sm:w-56 rounded-2xl bg-surface-solid border border-white/[0.13] shadow-[0_28px_72px_rgba(0,0,0,0.92)] overflow-hidden z-50"
          >
            <div className="px-3.5 py-2.5 border-b border-white/[0.08] bg-surface-solid-header flex items-center gap-2">
              <Languages className="w-3.5 h-3.5 text-accent" />
              <span className="text-xs font-semibold text-white">
                {t("nav.appLanguage")}
              </span>
            </div>

            <div className="p-1.5 space-y-0.5">
              {CONTENT_LANGUAGES.map((langOption) => {
                const isActive = contentLanguage === langOption.id;
                return (
                  <button
                    key={langOption.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isActive}
                    onClick={() => {
                      setContentLanguage(langOption.id);
                      setOpen(false);
                    }}
                    className={cn(
                      "w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer",
                      isActive
                        ? "bg-accent/18 text-white"
                        : "text-[#D4D8E6] hover:bg-white/[0.07] hover:text-white"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold tracking-wider shrink-0",
                          isActive
                            ? "bg-accent text-accent-fg"
                            : "bg-white/[0.07] text-[#A8AFC4]"
                        )}
                      >
                        {langOption.code}
                      </span>
                      <span className="text-[13px] font-semibold truncate">
                        {langOption.label}
                      </span>
                    </div>
                    {isActive && (
                      <Check className="w-3.5 h-3.5 text-accent shrink-0 stroke-[2.8]" />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
