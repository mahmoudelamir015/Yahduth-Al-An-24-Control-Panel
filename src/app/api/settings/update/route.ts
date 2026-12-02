import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["settings.manage"] && !staff.permissions["settings.site"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const form = await request.formData();
  const admin = supabaseAdmin();
  const { data: previous } = await admin.from("site_settings").select("breaking_enabled,search_enabled,search_placeholder").eq("id", true).maybeSingle();
  const nextSettings = {
    breaking_enabled: form.get("breakingEnabled") === "on",
    search_enabled: form.get("searchEnabled") === "on",
    search_placeholder: String(form.get("searchPlaceholder") ?? "ابحث في الأخبار").trim() || "ابحث في الأخبار",
  };
  const { error } = await admin.from("site_settings").upsert({
    id: true,
    ...nextSettings,
    updated_at: new Date().toISOString(),
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit({ actor: { id: staff.user.id }, action: "settings.update", targetTable: "site_settings", targetId: "true", oldData: previous, newData: nextSettings, request });
  return redirectTo(request, "/settings?saved=1");
}
