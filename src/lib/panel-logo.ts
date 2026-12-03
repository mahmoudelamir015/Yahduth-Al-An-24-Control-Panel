import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase-server";

/**
 * لوجو لوحة التحكم (شاشة الدخول + الشريط الجانبي).
 *
 * بيتحفظ جوه site_settings.appearance.panel_logo_url (JSONB) — من غير أي
 * migration جديدة، وبنفس الصف اللي فيه ألوان الموقع.
 * مفيش لوجو مخصص؟ نرجع اللوجو الافتراضي الموجود في public.
 */
export const DEFAULT_PANEL_LOGO = "/logo-new.png";

/** cached per-request: الـ layout وصفحة الإعدادات بيطلبوها في نفس الطلب. */
export const panelLogoUrl = cache(async (): Promise<string> => {
  try {
    const admin = supabaseAdmin();
    const { data, error } = await admin
      .from("site_settings")
      .select("appearance")
      .eq("id", true)
      .maybeSingle<{ appearance: unknown }>();
    if (error || !data) return DEFAULT_PANEL_LOGO;
    const appearance = data.appearance as Record<string, unknown> | null;
    const url = appearance && typeof appearance.panel_logo_url === "string" ? appearance.panel_logo_url.trim() : "";
    return url.length > 0 ? url : DEFAULT_PANEL_LOGO;
  } catch {
    return DEFAULT_PANEL_LOGO;
  }
});

/** هل الرابط من Cloudinary؟ (بنعرضه unoptimized لأن next/image محتاج remotePatterns). */
export function isRemoteLogo(url: string): boolean {
  return /^https?:\/\//i.test(url);
}
