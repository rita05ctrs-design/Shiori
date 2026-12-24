import { OG_SIZE, renderOgImage } from "@/lib/server/og-image";
import { getSupabasePublicServerClient } from "@/lib/supabase/server";

export const alt = "Profil Shiori";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const username = decodeURIComponent((await params).username).trim().replace(/^@/, "");
  const supabase = getSupabasePublicServerClient();
  // `public_profiles` already empties the favorites of private profiles
  const { data } = supabase
    ? await supabase
        .from("public_profiles")
        .select("username, display_name, favorite_media")
        .ilike("username", username.replace(/[%_\\]/g, "\\$&"))
        .maybeSingle()
    : { data: null };

  const favorites: { coverImage?: string }[] = Array.isArray(data?.favorite_media)
    ? data.favorite_media
    : [];
  return renderOgImage({
    eyebrow: `@${data?.username ?? username}`,
    title: String(data?.display_name || data?.username || username),
    subtitle: "Ses favoris et sa liste d'animés. Compare tes goûts avec les siens.",
    covers: favorites.map((f) => f?.coverImage),
  });
}
