import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";
import { supabaseAdmin } from "@/lib/supabase-server";

const BOARD_STATUSES = ["draft", "review", "scheduled", "published"] as const;

export async function PATCH(request: Request) {
  const staff = await requireStaff();
  const body = await request.json().catch(() => null) as { articleId?: unknown; status?: unknown } | null;
  const articleId = typeof body?.articleId === "string" ? body.articleId : "";
  const status = typeof body?.status === "string" && BOARD_STATUSES.includes(body.status as typeof BOARD_STATUSES[number]) ? body.status : "";
  if (!articleId || !status) return NextResponse.json({ error: "المقال والحالة المطلوبة ضروريان" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: article, error: readError } = await admin.from("articles")
    .select("id,title,slug,author_id,status,published_at,scheduled_at")
    .eq("id", articleId)
    .maybeSingle();
  if (readError) return NextResponse.json({ error: readError.message }, { status: 400 });
  if (!article) return NextResponse.json({ error: "المقال غير موجود" }, { status: 404 });

  const canEditAny = Boolean(staff.permissions["articles.edit"] || staff.isSuperAdmin);
  const isOwner = article.author_id === staff.user.id;
  if (status === "published" && !staff.permissions["articles.publish"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "النشر والجدولة يحتاجان صلاحية articles.publish" }, { status: 403 });
  }
  if (status === "scheduled" && !staff.permissions["articles.schedule"] && !staff.permissions["articles.publish"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "جدولة المقالات تحتاج صلاحية articles.schedule" }, { status: 403 });
  }
  if (!["published", "scheduled"].includes(status) && !canEditAny && !(isOwner && staff.permissions["articles.create"])) {
    return NextResponse.json({ error: "ليس لديك صلاحية تعديل حالة هذا المقال" }, { status: 403 });
  }
  if (status === "scheduled" && !article.scheduled_at) {
    return NextResponse.json({ error: "حدد موعد النشر من شاشة تعديل المقال أولاً" }, { status: 400 });
  }

  const update = {
    status,
    published_at: status === "published" ? article.published_at ?? new Date().toISOString() : status === "scheduled" ? article.published_at : null,
    scheduled_at: status === "scheduled" ? article.scheduled_at : null,
    archive_reason: null,
    trashed_by: null,
    trashed_at: null,
  };
  const { error } = await admin.from("articles").update(update).eq("id", articleId);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: `article.status.${status}`, targetTable: "articles", targetId: articleId, oldData: { status: article.status }, newData: update, request });
  if (article.status === "published" || status === "published") await notifyPublicRevalidation({ slug: article.slug, tags: ["articles"] });
  return NextResponse.json({ ok: true, status });
}