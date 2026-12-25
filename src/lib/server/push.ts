import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

interface PushConfig {
  vapid_public: string;
  vapid_private: string;
  cron_secret: string;
}

/** The site's own signing keys, created on first use and kept in a table only the server reads. */
export async function getPushConfig(db: SupabaseClient): Promise<PushConfig | null> {
  const read = () =>
    db.from("push_config").select("vapid_public, vapid_private, cron_secret").maybeSingle();
  let { data, error } = await read();
  if (error || !data) return null;
  if (!data.vapid_public) {
    const keys = webpush.generateVAPIDKeys();
    // `is null` makes a second server starting at the same moment keep the first one's keys
    await db
      .from("push_config")
      .update({ vapid_public: keys.publicKey, vapid_private: keys.privateKey })
      .eq("id", true)
      .is("vapid_public", null);
    ({ data, error } = await read());
  }
  return !error && data?.vapid_public && data.vapid_private ? (data as PushConfig) : null;
}
