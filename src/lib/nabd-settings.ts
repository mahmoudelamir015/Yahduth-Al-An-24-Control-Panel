import { coerceNabdSettings, type NadbSettings } from "./nabd";
import { supabaseAdmin } from "./supabase-server";

/**
 * قراءة إعدادات الشريط من site_settings.nabd.
 * لو العمود مش موجود أو القراءة فشلت، بنرجع الافتراضي بدل ما الصفحة تقع —
 * نفس أسلوب صفحة الإعدادات مع أعمدة الصيانة وأدسنس.
 */
export async function readNabdSettings(): Promise<{ settings: NadbSettings; ready: boolean }> {
  try {
    const admin = supabaseAdmin();
    const { data, error } = await admin.from("site_settings").select("nabd").eq("id", true).maybeSingle();
    if (error) return { settings: coerceNabdSettings(null), ready: false };
    return { settings: coerceNabdSettings((data as { nabd?: unknown } | null)?.nabd), ready: true };
  } catch {
    return { settings: coerceNabdSettings(null), ready: false };
  }
}

export interface NadbLastChange {
  at: string;
  actorName: string | null;
}

/** آخر حفظ لإعدادات نبض اليوم من اللوحة، واسم الموظف اللي حفظه. */
export async function readLastNabdChange(): Promise<NadbLastChange | null> {
  try {
    const admin = supabaseAdmin();
    const { data, error } = await admin
      .from("audit_logs")
      .select("created_at, actor_id")
      .eq("action", "settings.nabd.update")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;

    const row = data as { created_at: string; actor_id: string | null };
    let actorName: string | null = null;
    if (row.actor_id) {
      const { data: profile } = await admin
        .from("profiles")
        .select("full_name, email")
        .eq("id", row.actor_id)
        .maybeSingle();
      const person = profile as { full_name: string | null; email: string | null } | null;
      actorName = person?.full_name?.trim() || person?.email || null;
    }
    return { at: row.created_at, actorName };
  } catch {
    return null;
  }
}
