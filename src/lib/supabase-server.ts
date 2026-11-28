import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { supabaseEnv } from "./supabase-config";

/**
 * عميل السيرفر (كوكيز الجلسة) — يستخدم نفس الـ URL/المفتاح المنضّفين
 * من supabase-config حتى لا يتكرر خطأ المسافة/اسم المشروع في كل مكان.
 */
export async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(supabaseEnv.url, supabaseEnv.anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: () => { },
    },
  });
}

/** عميل إداري (service_role) — للسيرفر فقط، ممنوع استخدامه في المتصفح. */
export function supabaseAdmin() {
  return createClient(supabaseEnv.url, supabaseEnv.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
