import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["categories.manage"] && !staff.permissions["categories.edit"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح بإدارة الأقسام" }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json().catch(() => null) as { name?: string; slug?: string; description?: string; sortOrder?: number; isActive?: boolean } | null;
  if (!body) return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.name === "string") updates.name = body.name.trim();
  if (typeof body.slug === "string") updates.slug = body.slug.trim().toLowerCase();
  if (typeof body.description === "string") updates.description = body.description.trim() || null;
  if (typeof body.sortOrder === "number") updates.sort_order = body.sortOrder;
  if (typeof body.isActive === "boolean") updates.is_active = body.isActive;

  const admin = supabaseAdmin();
  const { data: oldRow } = await admin.from("categories").select("*").eq("id", id).maybeSingle();
  const { data, error } = await admin.from("categories").update(updates).eq("id", id).select("*").maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: "category.update", targetTable: "categories", targetId: id, oldData: oldRow, newData: data, request });
  // تعديل قسم (slug/active): نمسح صفحات القسم + الرئيسية.
  const slug = (data?.slug ?? oldRow?.slug) as string | undefined;
  await notifyPublicRevalidation({ paths: slug ? [`/category/${slug}`, "/"] : ["/"], tags: ["articles", "categories"] });
  return NextResponse.json({ category: data });
}

/**
 * DELETE /api/categories/[id]
 *
 * حذف ناعم (soft delete): بيعلّم القسم deleted_at + is_active=false، وبيعمل أرشفة
 * لمقالاته عبر soft_delete_category (archive_reason = 'category_deleted').
 * الحذف النهائي للقسم متاح للمدير العام فقط حين يكون القسم متمسوحاً بالفعل،
 * وبيعمل SET NULL لمقالاته قبل حذف الصف — لكن المسار ده مش بيستخدمه أي زر في الواجهة،
 * فبيتعامل عادةً كـ soft delete من الشاشة.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["categories.manage"] && !staff.permissions["categories.delete"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح بإدارة الأقسام" }, { status: 403 });
  }

  const { id } = await params;
  const admin = supabaseAdmin();
  const { data: category } = await admin.from("categories").select("id,name,slug,deleted_at").eq("id", id).maybeSingle();
  if (!category) return NextResponse.json({ error: "القسم غير موجود" }, { status: 404 });

  const isAlreadyDeleted = Boolean(category.deleted_at);
  const confirm = isAlreadyDeleted;

  if (confirm) {
    if (!staff.isSuperAdmin) return NextResponse.json({ error: "الحذف النهائي متاح للمدير العام فقط" }, { status: 403 });
    await admin.from("articles").update({ category_id: null }).eq("category_id", id);
    const { error } = await admin.from("categories").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await logAudit({ actor: { id: staff.user.id }, action: "category.hard_delete", targetTable: "categories", targetId: id, oldData: category, request });
    await notifyPublicRevalidation({ paths: [`/category/${category.slug}`, "/"], tags: ["articles", "categories"] });
    return NextResponse.json({ ok: true, hardDeleted: true });
  }

  const { data: rpcResult, error: rpcError } = await admin.rpc("soft_delete_category", { p_category_id: id, p_actor_id: staff.user.id });
  if (rpcError) return NextResponse.json({ error: rpcError.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: "category.soft_delete", targetTable: "categories", targetId: id, oldData: category, newData: { deleted_at: new Date().toISOString(), archivedArticleCount: rpcResult }, request });
  await notifyPublicRevalidation({ paths: [`/category/${category.slug}`, "/"], tags: ["articles", "categories"] });
  return NextResponse.json({ ok: true, archivedArticleCount: rpcResult, alreadyDeleted: false });
}