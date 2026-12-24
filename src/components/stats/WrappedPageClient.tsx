"use client";

import React from "react";
import Link from "next/link";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { ShioriWrappedCard } from "@/components/stats/ShioriWrappedCard";

export function WrappedPageClient() {
  const { library, hydrated } = useShiori();
  const { tr } = useTranslation();

  return (
    <div className="pt-28 pb-20 max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8">
      <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
        {tr("Ton année en animés et mangas")}
      </h1>
      {library.length > 0 ? (
        <div className="mt-6">
          <ShioriWrappedCard />
        </div>
      ) : (
        hydrated && (
          <div className="mt-4">
            <p className="text-base text-[#A3A7B8] max-w-xl leading-relaxed">
              {tr("Ajoute des titres à ta liste ou importe-la : ton bilan se crée tout seul, sans compte.")}
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <Link
                href="/settings#anilist"
                className="inline-flex items-center justify-center h-12 px-6 rounded-full bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold transition-colors"
              >
                {tr("Importer ma liste")}
              </Link>
              <Link
                href="/discover"
                className="inline-flex items-center justify-center h-12 px-6 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-white text-sm font-semibold transition-colors"
              >
                {tr("Commencer sans compte")}
              </Link>
            </div>
          </div>
        )
      )}
    </div>
  );
}
