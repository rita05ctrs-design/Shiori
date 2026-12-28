import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { ensureServerSupabaseProfile } from "@/lib/server/social-store";
import { siteOrigin } from "@/lib/server/site-origin";

/**
 * Server-side OAuth PKCE callback for Supabase (Google OAuth, Magic Links, etc.).
 * Exchanges the temporary authorization code on the server and stores the session
 * exclusively in HttpOnly cookies — tokens are never exposed in frontend URLs.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = siteOrigin(request);
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next") ?? "/";
  // Prevent open redirects: allow only safe internal paths
  const nextPath =
    rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/\\")
      ? rawNext
      : "/";

  // Sign-in started in the Windows app: hand the code back, only the app can use it
  if (searchParams.get("app") === "1") {
    return returnToApp(code);
  }

  if (code) {
    const supabase = await getSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const user = data?.user;
        if (user) {
          const displayName =
            (user.user_metadata?.display_name as string) ||
            (user.user_metadata?.full_name as string) ||
            (user.user_metadata?.name as string) ||
            user.email?.split("@")[0] ||
            "Membre Shiori";
          const username =
            (user.user_metadata?.username as string) || displayName;
          await ensureServerSupabaseProfile(supabase, {
            id: user.id,
            username,
            displayName,
            avatarUrl: (user.user_metadata?.avatar_url as string) ?? null,
          });
        }
        return NextResponse.redirect(`${origin}${nextPath}`);
      }
    }
  }

  // An expired reset link must lead to the page that explains it
  if (nextPath === "/reset-password") {
    return NextResponse.redirect(`${origin}/reset-password`);
  }
  return NextResponse.redirect(`${origin}/settings?auth_error=oauth_callback`);
}

function returnToApp(code: string | null) {
  // encodeURIComponent leaves nothing that could break out of the attribute
  const link = `shiori://auth-callback${code ? `?code=${encodeURIComponent(code).replace(/'/g, "%27")}` : ""}`;
  return new NextResponse(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="0;url=${link}"><title>Shiori</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:20px;text-align:center;background:#07080C;color:#F4F3EE;font:16px system-ui}a{justify-self:center;padding:12px 22px;border-radius:99px;background:#E5484D;color:#fff;text-decoration:none;font-weight:600}</style></head><body><p>Retourne dans l'application Shiori pour finir ta connexion.</p><a href="${link}">Ouvrir Shiori</a></body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    }
  );
}
