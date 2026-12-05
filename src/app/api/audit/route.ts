import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

const MAX_IDS = 200;

/**
 * حذف عمليات من سجل العمليات — للمدير العام (super_admin) فقط.
 * التحقق هنا على السيرفر، مش مجرد إخفاء الزرار في الواجهة.
 * عملية الحذف نفسها بتتسجل في السجل بعد التنفيذ.
 */
export async function DELETE(request: Request) {
  const staff = await requireStaff();
  if (!staff.isSuperAdmin) {
    return NextResponse.json({ error: "حذف سجل العمليات متاح للمدير العام فقط." }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as { ids?: unknown } | null;
  const rawIds = Array.isArray(body?.ids) ? body.ids : [];
  const ids = [...new Set(rawIds.map((value) => Number(value)))];
  if (ids.length === 0 || ids.length > MAX_IDS || ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
    return NextResponse.json({ error: `حدد من 1 إلى ${MAX_IDS} عملية صالحة.` }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: existing, error: readError } = await admin.from("audit_logs").select("id,action,target_table").in("id", ids);
  if (readError) return NextResponse.json({ error: readError.message }, { status: 400 });
  const found = existing ?? [];
  if (found.length === 0) return NextResponse.json({ error: "العمليات المحددة غير موجودة." }, { status: 404 });

  const foundIds = found.map((row) => row.id as number);
  const { error, count } = await admin.from("audit_logs").delete({ count: "exact" }).in("id", foundIds);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({
    actor: { id: staff.user.id },
    action: "audit.delete",
    targetTable: "audit_logs",
    targetId: foundIds.join(",").slice(0, 200),
    oldData: { count: foundIds.length, actions: found.map((row) => row.action).slice(0, 50) },
    newData: { deleted: count ?? foundIds.length },
    request,
  });

  return NextResponse.json({ ok: true, deleted: count ?? foundIds.length });
}
