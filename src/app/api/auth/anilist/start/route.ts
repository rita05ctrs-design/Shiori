import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ANILIST_STATE_COOKIE,
  buildAniListAuthorizeUrl,
} from "@/lib/server/anilist-oauth";
import { ANILIST_CLIENT_ID } from "@/lib/anilist-write";
import { isSecureRequest } from "@/lib/server/auth-store";
import { siteOrigin } from "@/lib/server/site-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Initiates the AniList OAuth 2.0 Authorization Code flow strictly server-side.
 * Generates a cryptographic CSRF `state` stored in an HttpOnly cookie.
 */
export async function GET(request: NextRequest) {
  const origin = siteOrigin(request);
  const state = crypto.randomBytes(24).toString("base64url");
  const authorizeUrl = buildAniListAuthorizeUrl(state, origin);

  if (!authorizeUrl) {
    // Without a secret, AniList hands the access straight to the visitor's browser
    return NextResponse.redirect(
      ANILIST_CLIENT_ID
        ? `https://anilist.co/api/v2/oauth/authorize?client_id=${ANILIST_CLIENT_ID}&response_type=token`
        : `${origin}/settings#anilist-import`
    );
  }

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(ANILIST_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 60 * 10, // 10 minutes
  });

  return response;
}
