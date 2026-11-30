import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

/**
 * إجراءات الموظفين: إيقاف/تفعيل الحساب وحذفه.
 * محصورة على users.manage، وبنستخدم service role عشان Supabase Auth
 * (ban / delete) مش متاح من الـ anon client.
 *
 * قواعد الحماية:
 *   • المستخدم مش يقدر يوقف/يحذف نفسه.
 *   • غير السوبر أدمن مش يقدر يلمس حساب سوبر أدمن.
 *   • منع تعطيل آخر سوبر أدمن نشط (نفس قاعدة الـ DB trigger بس على مستوى الحساب).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["users.manage"]) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const { id } = await params;
  const form = await request.formData();
  const action = String(form.get("action") ?? "");

  if (!["toggle", "delete"].includes(action)) {
    return NextResponse.json({ error: "إجراء غير معروف" }, { status: 400 });
  }
  if (id === staff.user.id) {
    return NextResponse.json({ error: "مش مسموح إنك تعدّل حسابك من هنا" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: target } = await admin
    .from("profiles")
    .select("id, email, full_name, status, role_id, roles(slug)")
    .eq("id", id)
    .maybeSingle();
  if (!target) return NextResponse.json({ error: "الموظف غير موجود" }, { status: 404 });

  const targetRole = (target.roles as unknown as { slug?: string } | null)?.slug ?? null;
  if (targetRole === "super_admin" && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح بتعديل حساب مدير عام" }, { status: 403 });
  }

  if (targetRole === "super_admin" && (action === "delete" || target.status === "active")) {
    const { count } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role_id", target.role_id)
      .eq("status", "active");
    if ((count ?? 0) <= 1) {
      return NextResponse.json({ error: "لا يمكن إيقاف أو حذف آخر مدير عام نشط" }, { status: 400 });
    }
  }

  if (action === "delete") {
    // حذف حساب Auth بيمسح profiles تلقائياً (ON DELETE CASCADE) وأي overrides.
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await logAudit({
      actor: { id: staff.user.id },
      action: "user.delete",
      targetTable: "profiles",
      targetId: id,
      oldData: { email: target.email, status: target.status, role: targetRole },
      request,
    });
    return redirectTo(request, "/users?deleted=1");
  }

  const nextStatus = target.status === "active" ? "disabled" : "active";
  const { error } = await admin.from("profiles").update({ status: nextStatus }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // تعطيل الحساب كمان بيمنع إنشاء جلسات جديدة من Supabase Auth (حماية مزدوجة).
  await admin.auth.admin.updateUserById(id, { ban_duration: nextStatus === "active" ? "none" : "876000h" }).catch(() => { });

  await logAudit({
    actor: { id: staff.user.id },
    action: nextStatus === "active" ? "user.enable" : "user.disable",
    targetTable: "profiles",
    targetId: id,
    oldData: { status: target.status },
    newData: { status: nextStatus },
    request,
  });

  return redirectTo(request, `/users?toggled=${encodeURIComponent(nextStatus)}`);
}
