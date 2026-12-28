import type { LibraryEntry } from "@/types/media";

/** A public AniList list that Shiori keeps reading, without any sign-in on AniList. */
export interface AniListFollow {
  username: string;
  /** The Shiori profile it belongs to: another account on this device must not receive it */
  profileId: string;
  includeAnime: boolean;
  includeManga: boolean;
  /** Start of the last reading, in ms */
  at: number;
}

export const FOLLOW_EVERY_MS = 6 * 60 * 60 * 1000;

/** Only what moved on AniList since the last reading: titles removed or edited in Shiori stay that way. */
export function followedChanges(
  library: LibraryEntry[],
  incoming: LibraryEntry[],
  since: number
): LibraryEntry[] {
  const mine = new Map(library.map((entry) => [entry.mediaId, entry]));
  return incoming.flatMap((entry) => {
    const updated = Date.parse(entry.updatedAt);
    const own = mine.get(entry.mediaId);
    if (!(updated > since) || (own && Date.parse(own.updatedAt) >= updated)) return [];
    return [{ ...own, ...entry }];
  });
}
