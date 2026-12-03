import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";
import { AD_FIELDS, canManageAds, validateAd } from "@/lib/ads-admin";

/**
 * /api/ads — قائمة الإعلانات وإنشاء إعلان.
 *
 * كل الفحوصات هنا على السيرفر: الصلاحية، نوع الإعلان، المكان، روابط https،
 * والجدولة. المتصفح بيبعت بيانات الإعلان بس (مش عدّادات المشاهدة/النقر).
 */

export async function GET() {
  const staff = await requireStaff();
  if (!canManageAds(staff)) {
    return NextResponse.json({ error: "غير مصرح بإدارة الإعلانات" }, { status: 403 });
  }
  const admin = supabaseAdmin();
  const { data, error } = await admin.from("ads").select(AD_FIELDS).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ads: data ?? [] });
}

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!canManageAds(staff)) {
    return NextResponse.json({ error: "غير مصرح بإدارة الإعلانات" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "بيانات الطلب غير صالحة" }, { status: 400 });

  const validated = validateAd(body);
  if (!validated.ok) return NextResponse.json({ error: validated.error }, { status: 400 });

  const admin = supabaseAdmin();
  const { data, error } = await admin.from("ads").insert(validated.values).select(AD_FIELDS).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: "ad.create", targetTable: "ads", targetId: data.id, newData: data, request });
  await notifyPublicRevalidation({ paths: ["/"], tags: ["ads"] });
  return NextResponse.json({ ad: data }, { status: 201 });
}
