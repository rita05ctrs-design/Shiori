import React, { Suspense } from "react";
import type { Metadata } from "next";
import { fetchDiscover } from "@/lib/anilist";
import { orCatalog } from "@/lib/server/or-catalog";
import { DiscoverClient } from "@/components/discover/DiscoverClient";

export const revalidate = 180;

export const metadata: Metadata = {
  title: "Découvrir des animés et mangas",
  description:
    "Trouve ton prochain animé ou manga par genre, ambiance, année, durée ou note, puis ajoute-le à ta liste en un clic.",
  alternates: { canonical: "/discover" },
};

export default async function DiscoverPage() {
  const { data: initial, dataAt } = await orCatalog("discover", async (strict) => {
    const result = await fetchDiscover({ type: "ANIME", sort: "TRENDING_DESC", page: 1, perPage: 24 });
    if (strict && result.degraded) throw new Error("AniList unavailable");
    return result;
  });

  return (
    <Suspense
      fallback={
        <div className="pt-28 max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-10 w-64 rounded-xl bg-white/[0.06] animate-pulse" />
        </div>
      }
    >
      <DiscoverClient
        initialItems={initial.items}
        initialTotal={initial.total}
        dataAt={dataAt}
        initialDegraded={initial.degraded}
      />
    </Suspense>
  );
}
