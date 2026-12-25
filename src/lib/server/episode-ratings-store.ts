import fs from "fs";
import os from "os";
import path from "path";
import {
  computeEpisodeCommunityMap,
  sanitizeStoredEpisodeRating,
  type EpisodeCommunitySummary,
  type UserEpisodeRatingRecord,
} from "@/lib/episode-ratings";
import {
  getSupabaseAdminClient,
  getSupabasePublicServerClient,
  getSupabaseServerClient,
} from "@/lib/supabase/server";

export const USER_EPISODE_RATINGS_STATS_KEY = "_shioriEpisodeRatings";
const MAX_LOCAL_RATINGS = 2000;
const MAX_PER_USER_RATINGS = 300;

const PROJECT_DATA_DIR = process.env.SHIORI_DATA_DIR
  ? path.resolve(process.env.SHIORI_DATA_DIR)
  : path.join(process.cwd(), ".shiori-data");
const TMP_DATA_DIR = path.join(os.tmpdir(), "shiori-data");

let resolvedDir: string | null = null;
const globalMem = globalThis as unknown as {
  __shioriEpisodeRatingsCache?: UserEpisodeRatingRecord[];
};

function getWritablePath(): string | null {
  if (resolvedDir) return path.join(resolvedDir, "episode-ratings.json");
  for (const dir of [PROJECT_DATA_DIR, TMP_DATA_DIR]) {
    try {
      if (!fs.existsSync(/* turbopackIgnore: true */ dir)) fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      resolvedDir = dir;
      return path.join(dir, "episode-ratings.json");
    } catch {
      // try next
    }
  }
  return null;
}

function readLocalRatings(): UserEpisodeRatingRecord[] {
  const filePath = getWritablePath();
  if (filePath && fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (Array.isArray(parsed)) {
        const clean = parsed
          .map(sanitizeStoredEpisodeRating)
          .filter((x): x is UserEpisodeRatingRecord => x !== null);
        globalMem.__shioriEpisodeRatingsCache = clean;
        return clean;
      }
    } catch {
      // ignore corrupt file
    }
  }
  return globalMem.__shioriEpisodeRatingsCache ?? [];
}

function writeLocalRatings(records: UserEpisodeRatingRecord[]): void {
  const trimmed = records.slice(0, MAX_LOCAL_RATINGS);
  globalMem.__shioriEpisodeRatingsCache = trimmed;
  const filePath = getWritablePath();
  if (!filePath) return;
  try {
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(trimmed), "utf8");
    fs.renameSync(tmp, filePath);
  } catch {
    // non-fatal on read-only FS
  }
}

function isUuid(val: string | null | undefined): val is string {
  return (
    typeof val === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
  );
}

/**
 * Reads all Shiori community episode ratings for a given anime across local disk
 * and Supabase `public.public_profiles.stats_summary._shioriEpisodeRatings`.
 */
export async function getEpisodeRatingsForAnime(
  mediaId: number,
  currentUserId?: string | null
): Promise<{
  summaryByEpisode: Record<number, EpisodeCommunitySummary>;
  myRatings: Record<number, { score: number; review: string; updatedAt: string }>;
}> {
  const allRecords: UserEpisodeRatingRecord[] = [...readLocalRatings()];

  try {
    const client =
      getSupabaseAdminClient() ??
      (await getSupabaseServerClient()) ??
      getSupabasePublicServerClient();

    if (client) {
      const { data: pubRows } = await client
        .from("public_profiles")
        .select("id, username, display_name, avatar_url, stats_summary")
        .limit(500);

      if (Array.isArray(pubRows)) {
        for (const row of pubRows) {
          const s = row.stats_summary;
          if (!s || typeof s !== "object") continue;
          const rawList = (s as Record<string, unknown>)[USER_EPISODE_RATINGS_STATS_KEY];
          if (!Array.isArray(rawList)) continue;
          for (const item of rawList) {
            const clean = sanitizeStoredEpisodeRating({
              ...(typeof item === "object" && item ? (item as Record<string, unknown>) : {}),
              userId: row.id,
              username: row.username,
              displayName: row.display_name,
              avatarUrl: row.avatar_url,
            });
            if (clean && clean.mediaId === mediaId) {
              allRecords.push(clean);
            }
          }
        }
      }
    }
  } catch {
    // non-fatal
  }

  const summaryByEpisode = computeEpisodeCommunityMap(allRecords, mediaId);
  const myRatings: Record<number, { score: number; review: string; updatedAt: string }> = {};

  if (currentUserId) {
    for (const rec of allRecords) {
      if (rec.mediaId === mediaId && rec.userId === currentUserId) {
        const prev = myRatings[rec.episodeNumber];
        if (!prev || new Date(rec.updatedAt).getTime() >= new Date(prev.updatedAt).getTime()) {
          myRatings[rec.episodeNumber] = {
            score: rec.score,
            review: rec.review,
            updatedAt: rec.updatedAt,
          };
        }
      }
    }
  }

  return { summaryByEpisode, myRatings };
}

/**
 * Upserts or deletes an authenticated member's rating for an episode, persisting
 * both locally and into their own `profiles.stats_summary._shioriEpisodeRatings`.
 */
export async function upsertUserEpisodeRating(input: {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  mediaId: number;
  episodeNumber: number;
  score: number | null; // null = delete
  review?: string;
}): Promise<{
  summaryByEpisode: Record<number, EpisodeCommunitySummary>;
  myRatings: Record<number, { score: number; review: string; updatedAt: string }>;
  persistedToCloud: boolean;
}> {
  const nowIso = new Date().toISOString();

  // 1) Local store update
  const local = readLocalRatings().filter(
    (r) =>
      !(
        r.userId === input.userId &&
        r.mediaId === input.mediaId &&
        r.episodeNumber === input.episodeNumber
      )
  );
  if (input.score !== null) {
    local.unshift({
      mediaId: input.mediaId,
      episodeNumber: input.episodeNumber,
      score: input.score,
      review: input.review ?? "",
      updatedAt: nowIso,
      userId: input.userId,
      username: input.username,
      displayName: input.displayName,
      avatarUrl: input.avatarUrl,
    });
  }
  writeLocalRatings(local);

  // 2) Persist inside authenticated user's own `profiles.stats_summary._shioriEpisodeRatings`
  let persistedToCloud = false;
  if (isUuid(input.userId)) {
    try {
      const client = getSupabaseAdminClient() ?? (await getSupabaseServerClient());
      if (client) {
        const { data: row } = await client
          .from("profiles")
          .select("stats_summary")
          .eq("id", input.userId)
          .maybeSingle();

        const currentSummary =
          row?.stats_summary && typeof row.stats_summary === "object"
            ? (row.stats_summary as Record<string, unknown>)
            : {};

        const prevMine = Array.isArray(currentSummary[USER_EPISODE_RATINGS_STATS_KEY])
          ? (currentSummary[USER_EPISODE_RATINGS_STATS_KEY] as unknown[])
              .map(sanitizeStoredEpisodeRating)
              .filter((x): x is UserEpisodeRatingRecord => x !== null)
          : [];

        const filtered = prevMine.filter(
          (r) => !(r.mediaId === input.mediaId && r.episodeNumber === input.episodeNumber)
        );
        if (input.score !== null) {
          filtered.unshift({
            mediaId: input.mediaId,
            episodeNumber: input.episodeNumber,
            score: input.score,
            review: input.review ?? "",
            updatedAt: nowIso,
          });
        }

        const compact = filtered.slice(0, MAX_PER_USER_RATINGS).map((r) => ({
          mediaId: r.mediaId,
          episodeNumber: r.episodeNumber,
          score: r.score,
          review: r.review,
          updatedAt: r.updatedAt,
        }));

        const { data: updated, error } = await client
          .from("profiles")
          .update({
            stats_summary: {
              ...currentSummary,
              [USER_EPISODE_RATINGS_STATS_KEY]: compact,
            },
          })
          .eq("id", input.userId)
          .select("id");

        if (!error && Array.isArray(updated) && updated.length > 0) {
          persistedToCloud = true;
        }
      }
    } catch {
      // non-fatal
    }
  }

  const latest = await getEpisodeRatingsForAnime(input.mediaId, input.userId);
  return { ...latest, persistedToCloud };
}
