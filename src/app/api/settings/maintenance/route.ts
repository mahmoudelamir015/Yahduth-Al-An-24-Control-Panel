import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

/**
 * تفعيل/إيقاف وضع الصيانة.
 * محتصر على settings.manage (نفس سياسة بقية الإعدادات)، وكل تغيير بيتسجل
 * في audit_logs عشان نعرف مين فعّل الصيانة وإمتى.
 */
export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["settings.manage"] && !staff.permissions["settings.maintenance"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const form = await request.formData();
  const enabled = form.get("enabled") === "on";
  const reason = String(form.get("reason") ?? "").trim() || null;
  const expectedRaw = String(form.get("expectedAt") ?? "").trim();
  const expectedAt = expectedRaw ? new Date(expectedRaw) : null;

  if (expectedAt && Number.isNaN(expectedAt.getTime())) {
    return NextResponse.json({ error: "وقت العودة غير صالح" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { error } = await admin.from("site_settings").upsert({
    id: true,
    maintenance_enabled: enabled,
    maintenance_reason: enabled ? reason : null,
    maintenance_expected_at: enabled && expectedAt ? expectedAt.toISOString() : null,
    maintenance_updated_at: new Date().toISOString(),
    maintenance_updated_by: staff.user.id,
  });

  if (error) {
    // 42703 = الأعمدة مش موجودة (migration 0019 لسه منتطبقة).
    const migrationMissing = error.code === "42703" || error.message.includes("maintenance_");
    return NextResponse.json(
      { error: migrationMissing ? "أعمدة وضع الصيانة غير موجودة — طبّق migration 0019_maintenance_mode.sql" : error.message },
      { status: 400 },
    );
  }

  await logAudit({
    actor: { id: staff.user.id },
    action: enabled ? "settings.maintenance.enable" : "settings.maintenance.disable",
    targetTable: "site_settings",
    targetId: "true",
    oldData: null,
    newData: { enabled, reason, expectedAt: expectedAt?.toISOString() ?? null },
    request,
  });

  return redirectTo(request, "/settings?maintenance=1");
}
