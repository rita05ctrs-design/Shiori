import type { MediaDetail, MediaItem } from "@/types/media";

let opened: MediaItem | null = null;

/** Called when a poster is pressed: its page starts from what the poster already knows. */
export function rememberOpened(media: MediaItem): void {
  opened = media;
}

/** A page for the poster just pressed, without the parts only AniList has. */
export function openedDetail(id: number): MediaDetail | null {
  if (opened?.id !== id) return null;
  return {
    ...opened,
    source: null,
    countryOfOrigin: null,
    hashtag: null,
    siteUrl: null,
    studios: opened.studio ? [opened.studio] : [],
    tags: [],
    characters: [],
    relations: [],
    recommendations: [],
    scoreDistribution: [],
    streamingEpisodes: [],
  };
}
