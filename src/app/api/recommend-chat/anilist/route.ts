import { answerAniList } from "@/lib/server/visitor-anilist";

/** The visitor's browser brings back what AniList refused to tell the server. */
export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 1_000_000) return new Response(null, { status: 413 });
  try {
    const { id, data } = JSON.parse(text);
    return new Response(null, { status: answerAniList(String(id), data) ? 204 : 404 });
  } catch {
    return new Response(null, { status: 400 });
  }
}
