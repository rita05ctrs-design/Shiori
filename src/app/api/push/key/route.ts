import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Alerts are sent by the Supabase function `push-send`, which also gives the public key. */
export async function GET() {
  const key = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/push-send`, {
    signal: AbortSignal.timeout(8000),
  })
    .then(async (res) => (res.ok ? (await res.json()).key : null))
    .catch(() => null);
  return NextResponse.json({ key });
}
