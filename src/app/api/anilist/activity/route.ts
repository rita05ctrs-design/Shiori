import { NextRequest, NextResponse } from "next/server";
import {
  cleanAniListMarkdown,
  queryAniList,
  readActivity,
  type AniListFeedItem,
  type AniListFeedReply,
} from "@/lib/catalogue/activity";
import { getAniListConnection } from "@/lib/server/anilist-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return readActivity(request, await getAniListConnection());
}

export async function POST(request: NextRequest) {
  const conn = await getAniListConnection();
  if (!conn?.accessToken) {
    return NextResponse.json(
      {
        ok: false,
        code: "NOT_CONNECTED",
        error: "Connecte ton compte AniList (OAuth) pour liker, répondre ou publier sur AniList.",
      },
      { status: 401 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const action = body?.action as "like" | "reply" | "post_text";

    if (action === "like") {
      const id = Number(body?.activityId);
      if (!Number.isInteger(id) || id <= 0) {
        return NextResponse.json({ ok: false, error: "activityId invalide" }, { status: 400 });
      }
      const mutation = `
        mutation ($id: Int!) {
          ToggleLikeV2(id: $id, type: ACTIVITY) {
            ... on ListActivity { id likeCount isLiked }
            ... on TextActivity { id likeCount isLiked }
          }
        }
      `;
      const data = await queryAniList(mutation, { id }, conn.accessToken);
      const updated = data?.ToggleLikeV2;
      return NextResponse.json({
        ok: true,
        likeCount: Number(updated?.likeCount ?? 0),
        isLiked: Boolean(updated?.isLiked),
      });
    }

    if (action === "reply") {
      const activityId = Number(body?.activityId);
      const text = String(body?.text ?? "").trim();
      if (!Number.isInteger(activityId) || activityId <= 0 || !text) {
        return NextResponse.json({ ok: false, error: "Réponse invalide." }, { status: 400 });
      }
      const mutation = `
        mutation ($activityId: Int!, $text: String!) {
          SaveActivityReply(activityId: $activityId, text: $text) {
            id
            text(asHtml: false)
            likeCount
            isLiked
            createdAt
            user {
              id
              name
              avatar { large medium }
              siteUrl
            }
          }
        }
      `;
      const data = await queryAniList(mutation, { activityId, text }, conn.accessToken);
      const r = data?.SaveActivityReply;
      const reply: AniListFeedReply = {
        id: Number(r.id),
        text: cleanAniListMarkdown(String(r.text ?? text)),
        likeCount: Number(r.likeCount ?? 0),
        isLiked: Boolean(r.isLiked),
        createdAt: Number(r.createdAt ?? Math.floor(Date.now() / 1000)),
        user: {
          id: Number(r.user?.id ?? conn.userId),
          name: String(r.user?.name ?? conn.username),
          avatarUrl: r.user?.avatar?.large ?? r.user?.avatar?.medium ?? conn.avatarUrl,
          siteUrl: r.user?.siteUrl ?? conn.siteUrl ?? `https://anilist.co/user/${conn.username}`,
        },
      };
      return NextResponse.json({ ok: true, reply });
    }

    if (action === "post_text") {
      const text = String(body?.text ?? "").trim();
      if (!text || text.length > 1000) {
        return NextResponse.json(
          { ok: false, error: "Le statut doit contenir entre 1 et 1000 caractères." },
          { status: 400 }
        );
      }
      const mutation = `
        mutation ($text: String!) {
          SaveTextActivity(text: $text) {
            id
            type
            text(asHtml: false)
            likeCount
            replyCount
            isLiked
            createdAt
            siteUrl
            user {
              id
              name
              avatar { large medium }
              siteUrl
            }
          }
        }
      `;
      const data = await queryAniList(mutation, { text }, conn.accessToken);
      const a = data?.SaveTextActivity;
      const item: AniListFeedItem = {
        id: Number(a.id),
        kind: "TEXT",
        statusRaw: null,
        progress: null,
        actionLabel: "A publié un statut sur AniList",
        text: cleanAniListMarkdown(String(a.text ?? text)),
        likeCount: Number(a.likeCount ?? 0),
        replyCount: Number(a.replyCount ?? 0),
        isLiked: Boolean(a.isLiked),
        createdAt: Number(a.createdAt ?? Math.floor(Date.now() / 1000)),
        siteUrl: a.siteUrl ?? null,
        user: {
          id: Number(a.user?.id ?? conn.userId),
          name: String(a.user?.name ?? conn.username),
          avatarUrl: a.user?.avatar?.large ?? a.user?.avatar?.medium ?? conn.avatarUrl,
          siteUrl: a.user?.siteUrl ?? conn.siteUrl ?? `https://anilist.co/user/${conn.username}`,
        },
        media: null,
      };
      return NextResponse.json({ ok: true, activity: item });
    }

    return NextResponse.json({ ok: false, error: "Action inconnue" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Erreur API AniList.",
      },
      { status: 502 }
    );
  }
}
