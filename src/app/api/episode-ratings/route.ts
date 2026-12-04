import { NextRequest, NextResponse } from "next/server";
import { sanitizeEpisodeRatingInput } from "@/lib/episode-ratings";
import {
  getEpisodeRatingsForAnime,
  upsertUserEpisodeRating,
} from "@/lib/server/episode-ratings-store";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/server/rate-limit";
import { isAuthenticatedActor, resolveServerActor } from "@/lib/server/social-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mediaId = Number(searchParams.get("mediaId"));
  if (!Number.isInteger(mediaId) || mediaId <= 0) {
    return NextResponse.json({ error: "mediaId invalide." }, { status: 400 });
  }

  const actor = await resolveServerActor();
  const userId = isAuthenticatedActor(actor) ? actor.id : null;
  const data = await getEpisodeRatingsForAnime(mediaId, userId);

  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`ep-rating:${ip}`, 30, 5 * 60 * 1000);
  if (!rl.ok) {
    return rateLimitResponse(rl.retryAfterSec, "Trop de notations envoyées. Réessayez dans un instant.");
  }

  const actor = await resolveServerActor();
  if (!isAuthenticatedActor(actor)) {
    return NextResponse.json(
      { error: "Connectez-vous pour synchroniser vos notes d'épisodes avec la communauté." },
      { status: 401 }
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Payload JSON invalide." }, { status: 400 });
  }

  const validated = sanitizeEpisodeRatingInput(body as Record<string, unknown>);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const result = await upsertUserEpisodeRating({
    userId: actor.id,
    username: actor.username,
    displayName: actor.displayName,
    avatarUrl: actor.avatarUrl,
    mediaId: validated.mediaId,
    episodeNumber: validated.episodeNumber,
    score: validated.score,
    review: validated.review,
  });

  return NextResponse.json({ ok: true, ...result }, { status: 200 });
}

export async function DELETE(request: NextRequest) {
  const actor = await resolveServerActor();
  if (!isAuthenticatedActor(actor)) {
    return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const mediaId = Number((body as Record<string, unknown> | null)?.mediaId);
  const episodeNumber = Number((body as Record<string, unknown> | null)?.episodeNumber);
  if (
    !Number.isInteger(mediaId) ||
    mediaId <= 0 ||
    !Number.isInteger(episodeNumber) ||
    episodeNumber <= 0
  ) {
    return NextResponse.json({ error: "Paramètres invalides." }, { status: 400 });
  }

  const result = await upsertUserEpisodeRating({
    userId: actor.id,
    username: actor.username,
    displayName: actor.displayName,
    avatarUrl: actor.avatarUrl,
    mediaId,
    episodeNumber,
    score: null,
  });

  return NextResponse.json({ ok: true, ...result }, { status: 200 });
}
