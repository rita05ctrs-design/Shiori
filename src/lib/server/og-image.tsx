import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

const COVER_HOST = "s4.anilist.co";

/** Inlines an AniList cover. Any other host is refused: profile rows are written by users. */
async function loadCover(url: string | null | undefined): Promise<string | null> {
  try {
    if (!url || new URL(url).hostname !== COVER_HOST) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(jpeg|png)/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

/** Shared 1200×630 card: text on the left, up to three covers on the right. */
export async function renderOgImage(card: {
  eyebrow: string;
  title: string;
  subtitle: string;
  covers?: (string | null | undefined)[];
}) {
  const covers = (await Promise.all((card.covers ?? []).slice(0, 3).map(loadCover))).filter(
    (c): c is string => c !== null
  );
  const [icon, font] = await Promise.all([
    readFile(join(process.cwd(), "public/icon-192.png"), "base64"),
    // The default font of Next.js 16 leaves uneven gaps between words
    readFile(join(process.cwd(), "src/assets/noto-sans-regular.ttf")),
  ]);
  const title = card.title.length > 80 ? `${card.title.slice(0, 79)}…` : card.title;
  const single = covers.length === 1;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: 64,
          color: "#F4F3EE",
          backgroundColor: "#07080C",
          backgroundImage: "linear-gradient(120deg, #07080C 45%, #3A1017 100%)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            height: "100%",
            width: covers.length === 0 ? 1072 : single ? 680 : 560,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", fontSize: 34, letterSpacing: 6 }}>
            <img src={`data:image/png;base64,${icon}`} width={64} height={64} alt="" />
            <span style={{ marginLeft: 20 }}>SHIORI</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 28, color: "#FF8A8E" }}>{card.eyebrow}</span>
            <span
              style={{ fontSize: title.length > 40 ? 52 : 68, lineHeight: 1.1, marginTop: 14 }}
            >
              {title}
            </span>
            <span style={{ fontSize: 30, color: "#B6BAC8", marginTop: 22, lineHeight: 1.35 }}>
              {card.subtitle}
            </span>
          </div>
          <span style={{ fontSize: 26, color: "#F0B95B" }}>Gratuit, en français, sans compte</span>
        </div>
        {covers.length > 0 && (
          <div style={{ display: "flex" }}>
            {covers.map((src, i) => (
              <img
                key={i}
                src={src}
                alt=""
                width={single ? 336 : 164}
                height={single ? 502 : 246}
                style={{ borderRadius: 18, objectFit: "cover", marginLeft: i === 0 ? 0 : 14 }}
              />
            ))}
          </div>
        )}
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Noto Sans", data: font }] }
  );
}
