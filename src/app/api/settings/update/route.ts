import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["settings.manage"]) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const form = await request.formData();
  const admin = supabaseAdmin();
  const { error } = await admin.from("site_settings").upsert({
    id: true,
    breaking_enabled: form.get("breakingEnabled") === "on",
    search_enabled: form.get("searchEnabled") === "on",
    search_placeholder: String(form.get("searchPlaceholder") ?? "ابحث في الأخبار").trim() || "ابحث في الأخبار",
    updated_at: new Date().toISOString(),
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return redirectTo(request, "/settings?saved=1");
}
