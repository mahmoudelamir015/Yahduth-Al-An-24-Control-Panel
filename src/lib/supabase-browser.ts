import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "./supabase-config";

export function supabaseBrowser() {
  return createBrowserClient(supabaseEnv.url, supabaseEnv.anonKey);
}
