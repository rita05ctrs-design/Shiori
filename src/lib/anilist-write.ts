import type { LibraryStatus, MediaType } from "@/types/media";

const ANILIST_GRAPHQL_URL = "https://graphql.anilist.co";

/** Public number of the "Shiori" app on AniList (anilist.co/settings/developer). Not a secret. */
export const ANILIST_CLIENT_ID = "57773";

/** Written by the /auth/anilist/callback page, read by ShioriContext. */
export const ANILIST_TOKEN_KEY = "shiori_anilist_token_v1";
export const ANILIST_STARTED_KEY = "shiori_anilist_started";

/** The visitor's own AniList access: AniList refuses the site's server, so the browser writes itself. */
export interface AniListDeviceLink {
  token: string;
  userId: number;
  name: string;
  avatarUrl: string | null;
  siteUrl: string | null;
  connectedAt: string;
  expiresAt: string;
}

export type AniListPush = { mediaId: number; title: string; detail: string } & (
  | ({ action: "save" } & SaveMediaListInput)
  | { action: "delete" }
  | { action: "favorite"; mediaType: MediaType; isFavorite: boolean }
);

const slotOf = (push: AniListPush) =>
  `${push.mediaId}:${push.action === "favorite" ? "favorite" : "entry"}`;

/** Only the last change of a title counts: ten quick +1 make one request. */
export function queuePush(queue: AniListPush[], push: AniListPush): AniListPush[] {
  return [...queue.filter((other) => slotOf(other) !== slotOf(push)), push];
}

/** What to do with a change that AniList did not take. */
export function pushFailure(status: number | undefined): "retry" | "expired" | "drop" {
  if (status === 401) return "expired";
  if (status === undefined || status === 429 || status === 403 || status >= 500) return "retry";
  return "drop";
}

/** Name and picture, when AniList was too busy to give them during the sign-in. */
export async function completeLink(link: AniListDeviceLink): Promise<AniListDeviceLink> {
  const { Viewer } = await queryAniListAuthed(
    link.token,
    "{ Viewer { id name siteUrl avatar { large } } }",
    {}
  );
  return { ...link, name: Viewer.name, siteUrl: Viewer.siteUrl, avatarUrl: Viewer.avatar?.large ?? null };
}

export async function sendPush(link: AniListDeviceLink, push: AniListPush): Promise<void> {
  if (push.action === "save") await saveMediaListEntryOnAniList(link.token, push);
  else if (push.action === "delete")
    await deleteMediaListEntryOnAniList(link.token, link.userId, push.mediaId);
  else await syncFavoriteOnAniList(link.token, push.mediaId, push.mediaType, push.isFavorite);
}

/* -------------------------------------------------------------------------- */
/* Bidirectional AniList GraphQL Mutations (Save / Delete / Favorite)         */
/* -------------------------------------------------------------------------- */

export type AniListMediaListStatus =
  | "CURRENT"
  | "PLANNING"
  | "COMPLETED"
  | "DROPPED"
  | "PAUSED"
  | "REPEATING";

export function mapShioriStatusToAniList(status: LibraryStatus): AniListMediaListStatus {
  switch (status) {
    case "WATCHING":
      return "CURRENT";
    case "COMPLETED":
      return "COMPLETED";
    case "ON_HOLD":
      return "PAUSED";
    case "DROPPED":
      return "DROPPED";
    case "PLAN_TO_WATCH":
    default:
      return "PLANNING";
  }
}

function parseIsoToFuzzyDate(
  iso?: string | null
): { year: number; month: number; day: number } | undefined {
  if (!iso) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  return { year, month, day };
}

async function queryAniListAuthed(
  accessToken: string,
  query: string,
  variables: Record<string, unknown>
) {
  const res = await fetch(ANILIST_GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.errors?.length) {
    const firstErr = json.errors?.[0];
    const err = new Error(firstErr?.message || `AniList API HTTP ${res.status}`) as Error & {
      status?: number;
    };
    // AniList answers 400 "Invalid token" for an expired or revoked access
    err.status = /invalid token/i.test(err.message) ? 401 : (firstErr?.status ?? res.status);
    throw err;
  }
  return json.data;
}

export interface SaveMediaListInput {
  mediaId: number;
  status: LibraryStatus;
  progress: number;
  score: number | null;
  notes?: string;
  startedAt?: string | null;
  completedAt?: string | null;
}

export async function saveMediaListEntryOnAniList(
  accessToken: string,
  input: SaveMediaListInput
): Promise<{
  id: number;
  mediaId: number;
  status: string;
  progress: number;
  score: number;
  updatedAt: number;
}> {
  const mutation = `
    mutation (
      $mediaId: Int!
      $status: MediaListStatus
      $progress: Int
      $scoreRaw: Int
      $notes: String
      $startedAt: FuzzyDateInput
      $completedAt: FuzzyDateInput
    ) {
      SaveMediaListEntry(
        mediaId: $mediaId
        status: $status
        progress: $progress
        scoreRaw: $scoreRaw
        notes: $notes
        startedAt: $startedAt
        completedAt: $completedAt
      ) {
        id
        mediaId
        status
        progress
        score(format: POINT_10_DECIMAL)
        updatedAt
      }
    }
  `;

  // Convert Shiori 0..10 score (supports 0.5 steps) -> AniList scoreRaw (0..100 universal integer)
  const scoreRaw = Math.max(0, Math.min(100, Math.round((input.score ?? 0) * 10)));

  const variables: Record<string, unknown> = {
    mediaId: Math.trunc(input.mediaId),
    status: mapShioriStatusToAniList(input.status),
    progress: Math.max(0, Math.trunc(input.progress ?? 0)),
  };

  // Nothing noted in Shiori must not erase the score or the notes already on AniList
  if (scoreRaw > 0) variables.scoreRaw = scoreRaw;
  if (input.notes) {
    variables.notes = input.notes;
  }

  const startedAt = parseIsoToFuzzyDate(input.startedAt);
  if (startedAt) variables.startedAt = startedAt;

  const completedAt = parseIsoToFuzzyDate(input.completedAt);
  if (completedAt) variables.completedAt = completedAt;

  const data = await queryAniListAuthed(accessToken, mutation, variables);
  const saved = data?.SaveMediaListEntry;
  if (!saved) {
    throw new Error("SaveMediaListEntry n'a renvoyé aucune entrée.");
  }
  return saved;
}

export async function deleteMediaListEntryOnAniList(
  accessToken: string,
  anilistUserId: number,
  mediaId: number
): Promise<{ deleted: boolean }> {
  // First locate the MediaList entry ID for (userId, mediaId)
  const lookupQuery = `
    query ($userId: Int, $mediaId: Int) {
      MediaList(userId: $userId, mediaId: $mediaId) {
        id
      }
    }
  `;

  let entryId: number | null = null;
  try {
    const lookup = await queryAniListAuthed(accessToken, lookupQuery, {
      userId: anilistUserId || undefined,
      mediaId: Math.trunc(mediaId),
    });
    entryId = lookup?.MediaList?.id ? Number(lookup.MediaList.id) : null;
  } catch (err) {
    // 404 Not Found means the item isn't on AniList -> already deleted
    const status = (err as { status?: number })?.status;
    if (status === 404) return { deleted: true };
    throw err;
  }

  if (!entryId) return { deleted: true };

  const deleteMutation = `
    mutation ($id: Int!) {
      DeleteMediaListEntry(id: $id) {
        deleted
      }
    }
  `;
  const data = await queryAniListAuthed(accessToken, deleteMutation, { id: entryId });
  return { deleted: Boolean(data?.DeleteMediaListEntry?.deleted) };
}

export async function syncFavoriteOnAniList(
  accessToken: string,
  mediaId: number,
  mediaType: MediaType,
  desiredFavorite: boolean
): Promise<{ isFavourite: boolean; toggled: boolean }> {
  // Check current favourite state on AniList first so the operation is idempotent
  const checkQuery = `
    query ($id: Int!) {
      Media(id: $id) {
        id
        isFavourite
      }
    }
  `;
  const checkData = await queryAniListAuthed(accessToken, checkQuery, {
    id: Math.trunc(mediaId),
  });
  const currentFav = Boolean(checkData?.Media?.isFavourite);
  if (currentFav === desiredFavorite) {
    return { isFavourite: currentFav, toggled: false };
  }

  const toggleMutation =
    mediaType === "MANGA"
      ? `mutation ($id: Int!) { ToggleFavourite(mangaId: $id) { manga { nodes { id } } } }`
      : `mutation ($id: Int!) { ToggleFavourite(animeId: $id) { anime { nodes { id } } } }`;

  await queryAniListAuthed(accessToken, toggleMutation, { id: Math.trunc(mediaId) });
  return { isFavourite: desiredFavorite, toggled: true };
}
