import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";

/** POST: أرشفة يدويّة عادية. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const { id } = await params;

  const admin = supabaseAdmin();
  const { data: article } = await admin
    .from("articles")
    .select("id, title, author_id, status, archive_reason")
    .eq("id", id)
    .maybeSingle();
  if (!article) return NextResponse.json({ error: "المقال غير موجود" }, { status: 404 });

  const isOwner = article.author_id === staff.user.id;
  const allowed =
    staff.permissions["articles.archive"] ||
    staff.permissions["articles.delete"] ||
    staff.permissions["articles.edit"] ||
    (isOwner && staff.permissions["articles.create"]);
  if (!allowed) return NextResponse.json({ error: "غير مصرح بأرشفة المقال" }, { status: 403 });

  if (article.status === "archived" && article.archive_reason === "manual") {
    return NextResponse.json({ ok: true, status: "archived", archiveReason: "manual" });
  }

  const { error } = await admin
    .from("articles")
    .update({
      status: "archived",
      archive_reason: "manual",
      trashed_by: null,
      trashed_at: null,
      is_breaking: false,
      breaking_expires_at: null,
    })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({
    actor: { id: staff.user.id },
    action: "article.archive.manual",
    targetTable: "articles",
    targetId: id,
    oldData: { status: article.status, archive_reason: null },
    newData: { status: "archived", archive_reason: "manual" },
    request,
  });

  // أرشفة = إزالة من الموقع العام. نمسح الكاش فوراً.
  const { data: fullRow } = await admin.from("articles").select("slug").eq("id", id).maybeSingle();
  if (article.status === "published" && fullRow?.slug) {
    await notifyPublicRevalidation({ slug: fullRow.slug as string, tags: ["articles"] });
  }

  return NextResponse.json({ ok: true, status: "archived", archiveReason: "manual" });
}

/** DELETE: نقل المقال المؤرشف إلى سلة المحذوفات — ليس hard delete. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const { id } = await params;

  if (!staff.permissions["articles.delete"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح بنقل المقال للسلة" }, { status: 403 });
  }

  const admin = supabaseAdmin();
  const { data: article } = await admin
    .from("articles")
    .select("id, title, status, archive_reason, author_id")
    .eq("id", id)
    .maybeSingle();
  if (!article) return NextResponse.json({ error: "المقال غير موجود" }, { status: 404 });

  if (article.status !== "archived") {
    return NextResponse.json({ error: "يمكن نقل المقال المؤرشف للسلة فقط" }, { status: 400 });
  }

  const { error } = await admin
    .from("articles")
    .update({ status: "trash", trashed_by: staff.user.id, trashed_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({
    actor: { id: staff.user.id },
    action: "article.trash",
    targetTable: "articles",
    targetId: id,
    oldData: { status: article.status, archive_reason: article.archive_reason },
    newData: { status: "trash", trashed_by: staff.user.id },
    request,
  });

  const { data: fullRow } = await admin.from("articles").select("slug").eq("id", id).maybeSingle();
  if (fullRow?.slug) {
    await notifyPublicRevalidation({ slug: fullRow.slug as string, tags: ["articles"] });
  }

  return NextResponse.json({ ok: true, status: "trash" });
}
