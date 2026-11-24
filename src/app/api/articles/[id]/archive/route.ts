import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

/**
 * POST /api/articles/[id]/archive — تحويل حالة المقال لـ "archived" (يختفي من الموقع العام).
 * الأرشفة بتعتبر ضمن صلاحيات التحرير (articles.edit) أو الحذف (articles.delete)،
 * ومش بتلمس المحتوى — قابل للرجوع منه بتعديل الحالة من صفحة التعديل.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const { id } = await params;

  const admin = supabaseAdmin();
  const { data: article } = await admin.from("articles").select("id, author_id, status").eq("id", id).maybeSingle();
  if (!article) return NextResponse.json({ error: "المقال غير موجود" }, { status: 404 });

  const isOwner = article.author_id === staff.user.id;
  const allowed =
    staff.permissions["articles.delete"] ||
    staff.permissions["articles.edit"] ||
    (isOwner && staff.permissions["articles.create"]);
  if (!allowed) return NextResponse.json({ error: "غير مصرح بأرشفة المقال" }, { status: 403 });

  if (article.status === "archived") return NextResponse.json({ ok: true, status: "archived" });

  const { error } = await admin
    .from("articles")
    .update({ status: "archived", is_breaking: false, breaking_expires_at: null })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true, status: "archived" });
}
