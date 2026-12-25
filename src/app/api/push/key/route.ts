import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { getPushConfig } from "@/lib/server/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const db = getSupabaseAdminClient();
  const config = db && (await getPushConfig(db));
  return NextResponse.json({ key: config?.vapid_public ?? null });
}
