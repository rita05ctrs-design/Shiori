import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  ANILIST_STATE_COOKIE,
  exchangeAniListCode,
  fetchAniListViewer,
  saveAniListConnection,
} from "@/lib/server/anilist-oauth";
import { ANILIST_STARTED_KEY, ANILIST_TOKEN_KEY } from "@/lib/anilist-write";
import { isSecureRequest } from "@/lib/server/auth-store";
import { siteOrigin } from "@/lib/server/site-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A bare page on purpose: Supabase, loaded on every other page, would take this
 * "#access_token" for its own and could sign the member out of Shiori.
 */
const DEVICE_LINK_PAGE = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Shiori</title><body style="background:#0b0c12"><script>
(async function () {
  var back = function (query) { location.replace("/settings?" + new URLSearchParams(query) + "#anilist-sync"); };
  var hash = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", location.pathname);
  try {
    var token = hash.get("access_token");
    var started = Number(localStorage.getItem("${ANILIST_STARTED_KEY}"));
    localStorage.removeItem("${ANILIST_STARTED_KEY}");
    if (!token) return back({ anilist_error: "access_denied" });
    // Only a sign-in begun here: a link sent by someone else must not attach their account
    if (!(Date.now() - started < 9e5)) return back({ anilist_error: "invalid_state" });
    // The access itself carries the member's number: AniList being busy must not lose the sign-in
    var id = Number(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub);
    var viewer = { id: id, name: "", siteUrl: null, avatar: null };
    try {
      var res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ query: "{ Viewer { id name siteUrl avatar { large } } }" })
      });
      viewer = (await res.json()).data.Viewer || viewer;
    } catch (e) { /* ShioriContext asks for the name again later */ }
    if (!viewer.id) throw new Error("AniList: no member number");
    localStorage.setItem("${ANILIST_TOKEN_KEY}", JSON.stringify({
      token: token, userId: viewer.id, name: viewer.name, siteUrl: viewer.siteUrl,
      avatarUrl: viewer.avatar && viewer.avatar.large, connectedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + (Number(hash.get("expires_in")) || 31536000) * 1000).toISOString()
    }));
    back({ anilist_connected: "1", anilist_user: viewer.name, anilist_storage: "device" });
  } catch (e) { back({ anilist_error: String(e && e.message || e).slice(0, 140) }); }
})();
</script></body></html>`;

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * AniList OAuth 2.0 Callback Route: /auth/anilist/callback
 *
 * Exchanges the authorization code strictly server-side using ANILIST_CLIENT_SECRET,
 * queries AniList Viewer identity, stores the encrypted access token in Supabase
 * (`public.profiles`) + encrypted HttpOnly cookie, and redirects back to /settings.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = siteOrigin(request);
  const code = searchParams.get("code");
  const returnedState = searchParams.get("state");
  const oauthError = searchParams.get("error");
  const oauthErrorDesc = searchParams.get("error_description");

  if (oauthError) {
    const msg = encodeURIComponent(oauthErrorDesc || oauthError);
    return NextResponse.redirect(
      `${origin}/settings?anilist_error=${msg}#anilist-sync`
    );
  }

  // The access is after the "#", which only the browser can read
  if (!code) {
    return new NextResponse(DEVICE_LINK_PAGE, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  }

  // Strictly enforce CSRF state verification (prevents OAuth login/link CSRF)
  const cookieStore = await cookies();
  const expectedState = cookieStore.get(ANILIST_STATE_COOKIE)?.value;
  if (!expectedState || !returnedState || !timingSafeEquals(expectedState, returnedState)) {
    return NextResponse.redirect(
      `${origin}/settings?anilist_error=invalid_state#anilist-sync`
    );
  }

  try {
    const { accessToken, expiresIn } = await exchangeAniListCode(code, origin);
    const viewer = await fetchAniListViewer(accessToken);

    const redirectParams = new URLSearchParams({
      anilist_connected: "1",
      anilist_user: viewer.name,
    });

    // Create redirect response first so saveAniListConnection can attach HttpOnly cookie
    const tempUrl = `${origin}/settings?${redirectParams.toString()}#anilist-sync`;
    const response = NextResponse.redirect(tempUrl);

    // Clear one-time CSRF state cookie
    response.cookies.set(ANILIST_STATE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: 0,
    });

    const persistResult = await saveAniListConnection(
      {
        accessToken,
        userId: viewer.id,
        username: viewer.name,
        avatarUrl: viewer.avatarUrl,
        siteUrl: viewer.siteUrl,
        expiresIn,
      },
      response
    );

    // Append storage metadata to the redirect Location header while keeping cookies intact
    if (persistResult.savedToSupabase) {
      redirectParams.set("anilist_storage", "supabase");
    } else if (persistResult.savedToAccount) {
      redirectParams.set("anilist_storage", "account");
    } else {
      redirectParams.set("anilist_storage", "cookie");
    }
    if (persistResult.supabaseError) {
      redirectParams.set("anilist_sb_warn", persistResult.supabaseError.slice(0, 140));
    }

    response.headers.set(
      "Location",
      `${origin}/settings?${redirectParams.toString()}#anilist-sync`
    );

    return response;
  } catch (err) {
    const msg = encodeURIComponent(
      err instanceof Error ? err.message : "Erreur lors de la connexion AniList"
    );
    return NextResponse.redirect(
      `${origin}/settings?anilist_error=${msg}#anilist-sync`
    );
  }
}
