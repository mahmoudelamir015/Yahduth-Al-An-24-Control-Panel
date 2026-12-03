import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";
import { AD_FIELDS, canManageAds, validateAd } from "@/lib/ads-admin";

/** /api/ads/[id] — تعديل أو حذف إعلان. العدّادات (views/clicks) مش بتتعدل من هنا. */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!canManageAds(staff)) {
    return NextResponse.json({ error: "غير مصرح بإدارة الإعلانات" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: "معرّف غير صالح" }, { status: 400 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "بيانات الطلب غير صالحة" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: existing, error: readError } = await admin.from("ads").select(AD_FIELDS).eq("id", id).maybeSingle();
  if (readError) return NextResponse.json({ error: readError.message }, { status: 400 });
  if (!existing) return NextResponse.json({ error: "الإعلان غير موجود" }, { status: 404 });

  // دمج القيم: اللي جاي في الطلب يغلب، والباقي يفضل زي ما هو.
  const merged = {
    title: body.title !== undefined ? body.title : existing.title,
    type: body.type !== undefined ? body.type : existing.type,
    mediaUrl: body.mediaUrl !== undefined ? body.mediaUrl : existing.media_url,
    targetUrl: body.targetUrl !== undefined ? body.targetUrl : existing.target_url,
    placement: body.placement !== undefined ? body.placement : existing.placement,
    startDate: body.startDate !== undefined ? body.startDate : existing.start_date,
    endDate: body.endDate !== undefined ? body.endDate : existing.end_date,
    isActive: body.isActive !== undefined ? body.isActive : existing.is_active,
  };

  const validated = validateAd(merged);
  if (!validated.ok) return NextResponse.json({ error: validated.error }, { status: 400 });

  const { data, error } = await admin
    .from("ads")
    .update({ ...validated.values, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(AD_FIELDS)
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: "ad.update", targetTable: "ads", targetId: id, oldData: existing, newData: data, request });
  await notifyPublicRevalidation({ paths: ["/"], tags: ["ads"] });
  return NextResponse.json({ ad: data });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!canManageAds(staff)) {
    return NextResponse.json({ error: "غير مصرح بإدارة الإعلانات" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: "معرّف غير صالح" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: existing } = await admin.from("ads").select(AD_FIELDS).eq("id", id).maybeSingle();
  const { error } = await admin.from("ads").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: "ad.delete", targetTable: "ads", targetId: id, oldData: existing, request });
  await notifyPublicRevalidation({ paths: ["/"], tags: ["ads"] });
  return NextResponse.json({ deleted: true });
}
