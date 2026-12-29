import type { HomeSectionId, HomeSectionPreference } from "@/types/media";

export const DEFAULT_HOME_SECTIONS: HomeSectionPreference[] = [
  { id: "hero", visible: true },
  { id: "weekly_episodes", visible: true },
  { id: "recommendations", visible: true },
  { id: "trending_season", visible: true },
  { id: "catalog_rails", visible: false },
  { id: "favorites_shelf", visible: false },
  { id: "stats_strip", visible: false },
  { id: "mood_roulette", visible: false },
  { id: "recent_activity", visible: false },
  { id: "community_pulse", visible: false },
];

/** The default until December 2026. It was saved for everyone, even without any change by the visitor. */
const PREVIOUS_DEFAULT =
  "hero trending_season weekly_episodes recommendations catalog_rails -favorites_shelf -stats_strip -mood_roulette -recent_activity -community_pulse";

export function normalizeHomeSections(raw: unknown): HomeSectionPreference[] {
  if (!Array.isArray(raw)) return DEFAULT_HOME_SECTIONS;
  const validIds = new Set(DEFAULT_HOME_SECTIONS.map((s) => s.id));
  const seen = new Set<HomeSectionId>();
  const out: HomeSectionPreference[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      "id" in item &&
      validIds.has((item as { id: HomeSectionId }).id)
    ) {
      const id = (item as { id: HomeSectionId }).id;
      if (!seen.has(id)) {
        seen.add(id);
        out.push({ id, visible: Boolean((item as { visible?: boolean }).visible ?? true) });
      }
    }
  }
  // Automatically migrate legacy v1 home layouts (prior to the immersive 2:3 carousels)
  if (!seen.has("trending_season")) return DEFAULT_HOME_SECTIONS;
  if (out.map((s) => (s.visible ? s.id : `-${s.id}`)).join(" ") === PREVIOUS_DEFAULT) {
    return DEFAULT_HOME_SECTIONS;
  }
  for (const def of DEFAULT_HOME_SECTIONS) {
    if (!seen.has(def.id)) out.push(def);
  }
  return out;
}
