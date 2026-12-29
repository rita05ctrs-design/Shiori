import React from "react";
import type { Metadata } from "next";
import { fetchHomeData } from "@/lib/anilist";
import { orCatalog } from "@/lib/server/or-catalog";
import { getSiteConfig } from "@/lib/server/site-config";
import { HomeDashboardClient } from "@/components/home/HomeDashboardClient";

export const revalidate = 300;

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function HomePage() {
  const [{ data, dataAt }, siteConfig] = await Promise.all([
    orCatalog("home", fetchHomeData),
    getSiteConfig(),
  ]);

  const featured = siteConfig.featuredHero;
  const heroItems =
    featured.enabled && featured.media
      ? [featured.media, ...data.hero.filter((item) => item.id !== featured.media!.id)]
      : data.hero;

  const enrichedData = {
    ...data,
    hero: heroItems,
  };

  const featuredHeroMeta =
    featured.enabled && featured.media
      ? {
          mediaId: featured.media.id,
          customTagline: featured.customTagline ?? "",
        }
      : null;

  const surprisePool = [
    ...data.topAnime,
    ...data.trending,
    ...data.movies,
    ...data.hiddenGems,
    ...data.shortBinge,
    ...data.manga,
  ];

  return (
    <HomeDashboardClient
      data={enrichedData}
      dataAt={dataAt}
      surprisePool={surprisePool}
      featuredHero={featuredHeroMeta}
    />
  );
}
