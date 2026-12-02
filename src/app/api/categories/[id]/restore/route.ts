import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["categories.manage"] && !staff.permissions["categories.delete"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح بإدارة الأقسام" }, { status: 403 });
  }
  const { id } = await params;
  const body = await request.json().catch(() => null) as { isActive?: boolean } | null;
  const admin = supabaseAdmin();
  const { data: category } = await admin.from("categories").select("id,name,deleted_at").eq("id", id).maybeSingle();
  if (!category) return NextResponse.json({ error: "القسم غير موجود" }, { status: 404 });
  if (!category.deleted_at) return NextResponse.json({ error: "القسم غير محذوف" }, { status: 400 });

  const { error } = await admin.from("categories").update({ deleted_at: null, is_active: body?.isActive ?? true, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const { error: restoreError } = await admin.from("articles")
    .update({ status: "draft", archive_reason: null, updated_at: new Date().toISOString() })
    .eq("category_id", id)
    .eq("status", "archived")
    .eq("archive_reason", "category_deleted");
  if (restoreError) return NextResponse.json({ error: restoreError.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: "category.restore", targetTable: "categories", targetId: id, oldData: { deleted_at: category.deleted_at }, newData: { deleted_at: null, is_active: body?.isActive ?? true }, request });
  return NextResponse.json({ ok: true });
}
