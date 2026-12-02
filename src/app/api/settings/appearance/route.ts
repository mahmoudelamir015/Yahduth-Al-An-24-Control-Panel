import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

const defaults = { header_bg: "#ffffff", primary: "#fb133a", breaking_bg: "#fdfbf7", show_author_card: true };
const isHexColor = (value: string) => /^#[0-9a-f]{6}$/i.test(value);

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["settings.manage"] && !staff.permissions["settings.appearance"] && !staff.isSuperAdmin) return NextResponse.json({ error: "غير مصرح" }, { status: 403 });

  const form = await request.formData();
  const color = (name: string, fallback: string) => {
    const value = String(form.get(name) ?? "").trim();
    return isHexColor(value) ? value : fallback;
  };
  const appearance = {
    header_bg: color("headerBg", defaults.header_bg),
    primary: color("primary", defaults.primary),
    breaking_bg: color("breakingBg", defaults.breaking_bg),
    show_author_card: form.get("showAuthorCard") === "on",
  };
  const admin = supabaseAdmin();
  const { data: previous } = await admin.from("site_settings").select("appearance").eq("id", true).maybeSingle();
  const { error } = await admin.from("site_settings").upsert({ id: true, appearance, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit({ actor: { id: staff.user.id }, action: "settings.appearance.update", targetTable: "site_settings", targetId: "true", oldData: previous?.appearance ?? null, newData: appearance, request });
  return redirectTo(request, "/settings/appearance?saved=1");
}
