import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizePreferences, type Preferences } from "@/lib/preferences";
import type { Profile } from "@/lib/types";

/** Preferenze complete dell'utente: tema equipaggiato + opzioni salvate nel profilo. */
export async function getPreferences(supabase: SupabaseClient, profile: Profile): Promise<Preferences> {
  const [{ data }, { count }] = await Promise.all([
    supabase
      .from("user_items")
      .select("shop_items(asset_key)")
      .eq("user_id", profile.id)
      .eq("item_type", "theme")
      .eq("equipped", true)
      .maybeSingle<{ shop_items: { asset_key: string } | null }>(),
    // lo sfondo animato si vede solo se è stato comprato
    supabase
      .from("user_items")
      .select("item_id", { count: "exact", head: true })
      .eq("user_id", profile.id)
      .eq("item_type", "background"),
  ]);

  const prefs = normalizePreferences({ ...profile.preferences, theme: data?.shop_items?.asset_key });
  return { ...prefs, lava: prefs.lava && !!count };
}
