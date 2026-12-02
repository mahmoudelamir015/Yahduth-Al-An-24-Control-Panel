import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";
import { supabaseAdmin } from "@/lib/supabase-server";

type BulkAction = "publish" | "archive" | "trash" | "change_category";

export async function POST(request: Request) {
  const staff = await requireStaff();
  const body = await request.json().catch(() => null) as { ids?: unknown; action?: unknown; categoryId?: unknown } | null;
  const ids = Array.isArray(body?.ids)
    ? [...new Set(body.ids.filter((id): id is string => typeof id === "string" && id.length > 0))]
    : [];
  const action = body?.action as BulkAction | undefined;
  if (!ids.length || ids.length > 200 || !["publish", "archive", "trash", "change_category"].includes(action ?? "")) {
    return NextResponse.json({ error: "حدد مقالات صالحة واختر إجراءً" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: articles, error: readError } = await admin.from("articles")
    .select("id,title,slug,author_id,status,published_at,category_id,archive_reason")
    .in("id", ids);
  if (readError) return NextResponse.json({ error: readError.message }, { status: 400 });
  if (!articles || articles.length !== ids.length) return NextResponse.json({ error: "بعض المقالات المحددة غير موجودة" }, { status: 404 });

  const canEdit = Boolean(staff.permissions["articles.edit"] || staff.isSuperAdmin);
  const canDelete = Boolean(staff.permissions["articles.delete"] || staff.isSuperAdmin);
  const canPublish = Boolean(staff.permissions["articles.publish"] || staff.isSuperAdmin);
  const canArchive = Boolean(staff.permissions["articles.archive"] || staff.permissions["articles.edit"] || staff.permissions["articles.delete"] || staff.isSuperAdmin);
  if (action === "publish" && !canPublish) return NextResponse.json({ error: "ليس لديك صلاحية نشر المقالات" }, { status: 403 });
  if (action === "trash" && !canDelete) return NextResponse.json({ error: "ليس لديك صلاحية نقل المقالات للسلة" }, { status: 403 });
  if (action === "change_category" && !canEdit) return NextResponse.json({ error: "ليس لديك صلاحية تعديل المقالات" }, { status: 403 });
  if (action === "archive" && !canArchive && !(staff.permissions["articles.create"] && articles.every((article) => article.author_id === staff.user.id))) {
    return NextResponse.json({ error: "ليس لديك صلاحية أرشفة هذه المقالات" }, { status: 403 });
  }
  if (action === "archive" && staff.permissions["articles.create"] && !canEdit && !canDelete && articles.some((article) => article.author_id !== staff.user.id)) {
    return NextResponse.json({ error: "يمكنك أرشفة مقالاتك فقط" }, { status: 403 });
  }
  if (action === "publish" && articles.some((article) => article.status === "trash")) {
    return NextResponse.json({ error: "استعد المقالات من السلة قبل نشرها" }, { status: 400 });
  }

  const categoryId = typeof body?.categoryId === "string" ? body.categoryId : "";
  if (action === "change_category") {
    if (!categoryId) return NextResponse.json({ error: "اختر القسم الجديد" }, { status: 400 });
    const { data: category, error } = await admin.from("categories").select("id").eq("id", categoryId).is("deleted_at", null).maybeSingle();
    if (error || !category) return NextResponse.json({ error: error?.message ?? "القسم غير موجود" }, { status: 400 });
  }

  const now = new Date().toISOString();
  const outcomes = await Promise.all(articles.map(async (article) => {
    const update = action === "publish"
      ? { status: "published", published_at: article.published_at ?? now, scheduled_at: null, archive_reason: null, trashed_by: null, trashed_at: null }
      : action === "archive"
        ? { status: "archived", archive_reason: "manual", trashed_by: null, trashed_at: null, is_breaking: false, breaking_expires_at: null }
        : action === "trash"
          ? { status: "trash", archive_reason: "manual", trashed_by: staff.user.id, trashed_at: now, is_breaking: false, breaking_expires_at: null }
          : { category_id: categoryId };
    const { error } = await admin.from("articles").update(update).eq("id", article.id);
    if (error) return { id: article.id, error: error.message };
    await logAudit({
      actor: { id: staff.user.id },
      action: action === "publish" ? "article.status.published" : action === "archive" ? "article.archive.manual" : action === "trash" ? "article.trash" : "article.category.bulk_update",
      targetTable: "articles",
      targetId: article.id,
      oldData: { status: article.status, category_id: article.category_id },
      newData: update,
      request,
    });
    return { id: article.id, slug: article.slug, previousStatus: article.status, error: null };
  }));

  const failed = outcomes.filter((outcome) => outcome.error);
  if (outcomes.some((outcome) => !outcome.error && (action !== "change_category" || outcome.previousStatus === "published"))) {
    await notifyPublicRevalidation({ tags: ["articles"] });
  }
  return NextResponse.json({ ok: failed.length === 0, updated: outcomes.length - failed.length, failed });
}