import { NextRequest, NextResponse } from "next/server";
import {
  getAniListConnection,
  getAniListOAuthConfig,
  isAniListOAuthConfigured,
} from "@/lib/server/anilist-oauth";
import { ANILIST_CLIENT_ID } from "@/lib/anilist-write";
import type { AniListConnectionStatus } from "@/types/media";
import { siteOrigin } from "@/lib/server/site-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Returns safe, non-secret AniList OAuth connection status for the active user.
 * Never returns the OAuth access token to the browser.
 */
export async function GET(request: NextRequest) {
  const origin = siteOrigin(request);
  const configured = isAniListOAuthConfigured() || Boolean(ANILIST_CLIENT_ID);
  const cfg = getAniListOAuthConfig(origin);
  const conn = await getAniListConnection();

  const payload: AniListConnectionStatus = {
    configured,
    connected: Boolean(conn),
    storage: conn?.storage ?? null,
    redirectUri:
      cfg?.redirectUri ??
      process.env.NEXT_PUBLIC_ANILIST_REDIRECT_URI ??
      `${origin}/auth/anilist/callback`,
    user: conn
      ? {
          id: conn.userId,
          name: conn.username,
          avatarUrl: conn.avatarUrl,
          siteUrl: conn.siteUrl,
        }
      : null,
    connectedAt: conn?.connectedAt ?? null,
    expiresAt: conn?.expiresAt ?? null,
  };

  return NextResponse.json(payload);
}
