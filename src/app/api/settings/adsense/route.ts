import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";

/**
 * إعدادات جوجل أدسنس — للمدير العام فقط (server-side check).
 *
 * Publisher ID لازم يكون بالشكل ca-pub- + 16 رقم. مفيش أي كود HTML بيتحفظ
 * هنا: الموقع بيولّد الكود بنفسه من المعرّف ده.
 */

const PUBLISHER_PATTERN = /^ca-pub-\d{16}$/;

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.isSuperAdmin) {
    return NextResponse.json({ error: "إعدادات أدسنس متاحة للمدير العام فقط" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as { publisherId?: unknown; enabled?: unknown } | null;
  if (!body) return NextResponse.json({ error: "بيانات الطلب غير صالحة" }, { status: 400 });

  const publisherId = typeof body.publisherId === "string" ? body.publisherId.trim() : "";
  const enabled = body.enabled === true;

  if (publisherId && !PUBLISHER_PATTERN.test(publisherId)) {
    return NextResponse.json({ error: "معرّف الناشر لازم يكون بالشكل ca-pub-1234567890123456 (16 رقم)" }, { status: 400 });
  }
  if (enabled && !publisherId) {
    return NextResponse.json({ error: "حط معرّف الناشر الأول قبل التفعيل" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: previous } = await admin
    .from("site_settings")
    .select("adsense_publisher_id, adsense_enabled")
    .eq("id", true)
    .maybeSingle<{ adsense_publisher_id: string | null; adsense_enabled: boolean | null }>();

  const { error } = await admin.from("site_settings").upsert({
    id: true,
    adsense_publisher_id: publisherId || null,
    adsense_enabled: enabled,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    const missingColumn = error.code === "42703" || error.code === "PGRST204";
    return NextResponse.json(
      { error: missingColumn ? "أعمدة أدسنس مش موجودة في قاعدة البيانات — طبّق migration 0033 الأول" : error.message },
      { status: 400 },
    );
  }

  await logAudit({
    actor: { id: staff.user.id },
    action: "settings.adsense.update",
    targetTable: "site_settings",
    targetId: "true",
    oldData: previous ?? null,
    newData: { adsense_publisher_id: publisherId || null, adsense_enabled: enabled },
    request,
  });
  await notifyPublicRevalidation({ paths: ["/"], tags: ["ads"] });

  return NextResponse.json({ publisherId: publisherId || null, enabled });
}
