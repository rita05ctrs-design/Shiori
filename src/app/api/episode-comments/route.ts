import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { resolveServerActor } from "@/lib/server/social-store";
import { checkRateLimit, rateLimitResponse, sanitizeSafeImageUrl } from "@/lib/server/rate-limit";
import type { EpisodeCommentItem } from "@/types/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = "id, user_id, body, created_at";

type Db = NonNullable<Awaited<ReturnType<typeof getSupabaseServerClient>>>;
type Row = { id: string; user_id: string; body: string; created_at: string };

const positiveInt = (raw: unknown) => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const unavailable = () =>
  NextResponse.json({ error: "Discussions indisponibles pour le moment." }, { status: 503 });

/** Names come from the profiles, never from the request: nobody can sign as someone else. */
async function withAuthors(db: Db, rows: Row[]): Promise<EpisodeCommentItem[]> {
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const { data } = ids.length
    ? await db.from("public_profiles").select("id, username, display_name, avatar_url").in("id", ids)
    : { data: [] };
  const authors = new Map((data ?? []).map((p) => [String(p.id), p]));
  return rows.map((r) => {
    const author = authors.get(r.user_id);
    return {
      id: r.id,
      userId: r.user_id,
      username: author?.username ?? null,
      displayName: author?.display_name || author?.username || "Membre",
      avatarUrl: sanitizeSafeImageUrl(author?.avatar_url),
      body: r.body,
      createdAt: r.created_at,
    };
  });
}

export async function GET(request: NextRequest) {
  const mediaId = positiveInt(request.nextUrl.searchParams.get("mediaId"));
  const episode = positiveInt(request.nextUrl.searchParams.get("episode"));
  if (!mediaId || !episode) {
    return NextResponse.json({ error: "Épisode invalide." }, { status: 400 });
  }
  const db = await getSupabaseServerClient();
  if (!db) return unavailable();
  const { data, error } = await db
    .from("episode_comments")
    .select(COLUMNS)
    .eq("media_id", mediaId)
    .eq("episode", episode)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return unavailable();
  return NextResponse.json({ comments: await withAuthors(db, data) });
}

export async function POST(request: NextRequest) {
  const actor = await resolveServerActor();
  if (actor.source !== "supabase") {
    return NextResponse.json({ error: "Connectez-vous pour participer." }, { status: 401 });
  }
  const limit = checkRateLimit(`episode:comment:${actor.id}`, 10, 60_000);
  if (!limit.ok) return rateLimitResponse(limit.retryAfterSec);

  const body = await request.json().catch(() => null);
  const mediaId = positiveInt(body?.mediaId);
  const episode = positiveInt(body?.episode);
  const text = typeof body?.body === "string" ? body.body.trim() : "";
  if (!mediaId || !episode || !text || text.length > 600) {
    return NextResponse.json(
      { error: "Le message doit contenir entre 1 et 600 caractères." },
      { status: 400 }
    );
  }
  const db = await getSupabaseServerClient();
  if (!db) return unavailable();
  const { data, error } = await db
    .from("episode_comments")
    .insert({ user_id: actor.id, media_id: mediaId, episode, body: text })
    .select(COLUMNS)
    .single();
  if (error) return unavailable();
  return NextResponse.json({ comment: (await withAuthors(db, [data]))[0] });
}

/** Database rules decide: the author, or the site's staff. */
export async function DELETE(request: NextRequest) {
  const actor = await resolveServerActor();
  if (actor.source !== "supabase") {
    return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get("id") ?? "";
  const db = await getSupabaseServerClient();
  if (!db) return unavailable();
  const { data, error } = UUID_RE.test(id)
    ? await db.from("episode_comments").delete().eq("id", id).select("id")
    : { data: [], error: null };
  if (error) return unavailable();
  if (!data?.length) return NextResponse.json({ error: "Message introuvable." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
