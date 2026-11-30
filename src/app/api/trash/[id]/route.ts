import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.isSuperAdmin) return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  const { id } = await params;
  const body = await request.json().catch(() => null) as { publish?: boolean; categoryId?: string | null } | null;
  const admin = supabaseAdmin();
  const { data: article } = await admin.from("articles").select("id,title,status,category_id").eq("id", id).maybeSingle();
  if (!article) return NextResponse.json({ error: "المقال غير موجود" }, { status: 404 });
  if (article.status !== "trash") return NextResponse.json({ error: "المقال ليس في السلة" }, { status: 400 });

  const categoryId = typeof body?.categoryId === "string" && body.categoryId ? body.categoryId : null;
  const update = {
    status: body?.publish ? "published" : "draft",
    archive_reason: null,
    category_id: categoryId,
    trashed_by: null,
    trashed_at: null,
    published_at: body?.publish ? new Date().toISOString() : null,
  };
  const { error } = await admin.from("articles").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: body?.publish ? "article.restore.publish" : "article.restore.archive", targetTable: "articles", targetId: id, oldData: { status: "trash" }, newData: update, request });
  return NextResponse.json({ ok: true, status: update.status });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.isSuperAdmin) return NextResponse.json({ error: "الحذف النهائي متاح للمدير العام فقط" }, { status: 403 });
  const { id } = await params;
  const admin = supabaseAdmin();
  const { data: article } = await admin.from("articles").select("id,title,status,author_id,category_id").eq("id", id).maybeSingle();
  if (!article) return NextResponse.json({ error: "المقال غير موجود" }, { status: 404 });
  if (article.status !== "trash") return NextResponse.json({ error: "يمكن الحذف النهائي من السلة فقط" }, { status: 400 });

  await admin.from("article_media").delete().eq("article_id", id);
  const { error } = await admin.from("articles").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: "article.hard_delete", targetTable: "articles", targetId: id, oldData: article, request });
  return NextResponse.json({ ok: true, hardDeleted: true });
}
