import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireStaff } from "@/lib/auth";
import { canManageNabd, cityBySlug, nabdDefaults, type NadbSettings } from "@/lib/nabd";
import { redirectTo } from "@/lib/redirect";
import { notifyPublicRevalidation } from "@/lib/revalidate";
import { supabaseAdmin } from "@/lib/supabase-server";

/**
 * POST /api/settings/nabd — حفظ إعدادات شريط «نبض اليوم».
 *
 * بيكتب عمود واحد في site_settings بشكل {"enabled","prayers","cityPicker","install","defaultCity"}
 * — نفس الشكل اللي الموقع بيقرأه. المدينة بتتحقق من قائمة المدن نفسها، فأي
 * قيمة غريبة بترجع للمدينة الافتراضية بدل ما تتخزن.
 */
export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!canManageNabd(staff.permissions, staff.isSuperAdmin)) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const form = await request.formData();
  const requestedCity = String(form.get("defaultCity") ?? "").trim();
  const next: NadbSettings = {
    enabled: form.get("enabled") === "on",
    prayers: form.get("prayers") === "on",
    cityPicker: form.get("cityPicker") === "on",
    install: form.get("install") === "on",
    defaultCity: cityBySlug(requestedCity) ? requestedCity : nabdDefaults.defaultCity,
  };

  const admin = supabaseAdmin();
  const { data: previous, error: readError } = await admin
    .from("site_settings")
    .select("nabd")
    .eq("id", true)
    .maybeSingle();

  if (readError) {
    return NextResponse.json(
      { error: "عمود إعدادات نبض اليوم مش موجود في قاعدة البيانات — طبّق migration 0035_nabd_admin.sql الأول." },
      { status: 400 },
    );
  }

  const { error } = await admin.from("site_settings").upsert({
    id: true,
    nabd: next,
    updated_at: new Date().toISOString(),
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({
    actor: { id: staff.user.id },
    action: "settings.nabd.update",
    targetTable: "site_settings",
    targetId: "true",
    oldData: (previous as { nabd?: unknown } | null)?.nabd ?? null,
    newData: next,
    request,
  });

  // الموقع بيكاش إعدادات الشريط تحت الوسمين دول — إبطالهم بيخلي التغيير يظهر فورًا.
  await notifyPublicRevalidation({ tags: ["nabd-settings", "settings"] });

  return redirectTo(request, "/settings/nabd?saved=1");
}
