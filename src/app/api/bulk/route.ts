import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";

/**
 * POST /api/bulk — الإجراءات الجماعية للمقالات والأقسام.
 *
 * كل إجراء بيتحقق من صلاحيته على السيرفر (مش في الواجهة)، والصفوف بتتفلتر
 * حسب الصلاحية: موظف عنده articles.edit بس يقدر يأرشف مقالاته هو، والباقي
 * بيتخطى ويترجع في العدّاد.
 *
 * الحذف النهائي (hard_delete) بيتم من هنا كمان، لكن بشروط أضيق: المدير العام
 * فقط، وعلى مقالات في سلة المحذوفات فقط — نفس قواعد /api/trash/[id].
 */

const MAX_IDS = 100;

const ARTICLE_ACTIONS = ["publish", "archive", "trash", "restore", "hard_delete"] as const;
const CATEGORY_ACTIONS = ["activate", "deactivate"] as const;
type ArticleAction = (typeof ARTICLE_ACTIONS)[number];
type CategoryAction = (typeof CATEGORY_ACTIONS)[number];

interface ArticleRow {
  id: string;
  slug: string;
  status: string;
  author_id: string | null;
}

function parseIds(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const ids = [...new Set(raw.filter((value): value is string => typeof value === "string" && value.trim().length > 0))];
  if (ids.length === 0 || ids.length > MAX_IDS) return null;
  return ids;
}

export async function POST(request: Request) {
  const staff = await requireStaff();
  const body = (await request.json().catch(() => null)) as { entity?: unknown; action?: unknown; ids?: unknown } | null;
  const entity = body?.entity === "categories" ? "categories" : body?.entity === "articles" ? "articles" : null;
  const action = typeof body?.action === "string" ? body.action : "";
  const ids = parseIds(body?.ids);
  if (!entity || !action || !ids) {
    return NextResponse.json({ error: "طلب غير صالح (حد أقصى 100 عنصر)." }, { status: 400 });
  }

  const admin = supabaseAdmin();

  if (entity === "categories") {
    if (!CATEGORY_ACTIONS.includes(action as CategoryAction)) {
      return NextResponse.json({ error: "إجراء غير معروف للأقسام." }, { status: 400 });
    }
    if (!staff.permissions["categories.manage"] && !staff.isSuperAdmin) {
      return NextResponse.json({ error: "غير مصرح بإدارة الأقسام" }, { status: 403 });
    }
    const isActive = action === "activate";
    const { error, count } = await admin
      .from("categories")
      .update({ is_active: isActive, updated_at: new Date().toISOString() }, { count: "exact" })
      .in("id", ids);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAudit({
      actor: { id: staff.user.id },
      action: `category.bulk.${action}`,
      targetTable: "categories",
      targetId: ids.join(",").slice(0, 200),
      newData: { ids: ids.length, is_active: isActive },
      request,
    });
    await notifyPublicRevalidation({ paths: ["/"], tags: ["articles", "categories"] });
    return NextResponse.json({ ok: true, affected: count ?? ids.length });
  }

  if (!ARTICLE_ACTIONS.includes(action as ArticleAction)) {
    return NextResponse.json({ error: "إجراء غير معروف للمقالات." }, { status: 400 });
  }
  const articleAction = action as ArticleAction;

  // الصلاحية العامة لكل إجراء.
  const canPublish = Boolean(staff.permissions["articles.publish"]);
  const canEdit = Boolean(staff.permissions["articles.edit"]);
  const canDelete = Boolean(staff.permissions["articles.delete"]) || staff.isSuperAdmin;

  if (articleAction === "publish" && !canPublish) {
    return NextResponse.json({ error: "ليس لديك صلاحية النشر (articles.publish)" }, { status: 403 });
  }
  if (articleAction === "trash" && !canDelete) {
    return NextResponse.json({ error: "ليس لديك صلاحية النقل للسلة (articles.delete)" }, { status: 403 });
  }
  if (articleAction === "restore" && !canDelete && !staff.permissions["trash.view"]) {
    return NextResponse.json({ error: "ليس لديك صلاحية استرجاع المقالات" }, { status: 403 });
  }
  if (articleAction === "archive" && !canEdit && !canDelete && !staff.permissions["articles.create"]) {
    return NextResponse.json({ error: "ليس لديك صلاحية أرشفة المقالات" }, { status: 403 });
  }
  // الحذف النهائي للمدير العام فقط — نفس قاعدة الحذف الفردي في /api/trash/[id].
  if (articleAction === "hard_delete" && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "الحذف النهائي متاح للمدير العام فقط" }, { status: 403 });
  }

  const { data, error: readError } = await admin
    .from("articles")
    .select("id, slug, status, author_id")
    .in("id", ids);
  if (readError) return NextResponse.json({ error: readError.message }, { status: 400 });

  const rows = (data ?? []) as ArticleRow[];
  // الأرشيف: اللي معندوش edit/delete يقدر يأرشف مقالاته هو فقط.
  const allowedRows = rows.filter((row) => {
    if (articleAction !== "archive") return true;
    if (canEdit || canDelete) return true;
    return row.author_id === staff.user.id;
  });
  if (allowedRows.length === 0) {
    return NextResponse.json({ error: "مفيش صفوف مسموح لك تنفيذ الإجراء عليها." }, { status: 403 });
  }

  const allowedIds = allowedRows.map((row) => row.id);
  const now = new Date().toISOString();

  // الاسترجاع بيعتمد على حالة الصف: من السلة → أرشيف، ومن الأرشيف → مسودة.
  if (articleAction === "restore") {
    const fromTrash = allowedRows.filter((row) => row.status === "trash").map((row) => row.id);
    const fromArchive = allowedRows.filter((row) => row.status !== "trash").map((row) => row.id);
    const results = await Promise.all([
      fromTrash.length > 0
        ? admin.from("articles").update({ status: "archived", trashed_by: null, trashed_at: null }, { count: "exact" }).in("id", fromTrash)
        : Promise.resolve({ error: null, count: 0 }),
      fromArchive.length > 0
        ? admin.from("articles").update({ status: "draft", trashed_by: null, trashed_at: null }, { count: "exact" }).in("id", fromArchive)
        : Promise.resolve({ error: null, count: 0 }),
    ]);
    const failure = results.find((result) => result.error);
    if (failure?.error) return NextResponse.json({ error: failure.error.message }, { status: 400 });

    await logAudit({
      actor: { id: staff.user.id },
      action: "article.bulk.restore",
      targetTable: "articles",
      targetId: allowedIds.join(",").slice(0, 200),
      newData: { fromTrash: fromTrash.length, fromArchive: fromArchive.length },
      request,
    });
    return NextResponse.json({
      ok: true,
      affected: fromTrash.length + fromArchive.length,
      skipped: rows.length - allowedRows.length,
    });
  }

  // الحذف النهائي: بيتم على مقالات السلة بس، مرة واحدة لكل المحدد.
  if (articleAction === "hard_delete") {
    const trashIds = allowedRows.filter((row) => row.status === "trash").map((row) => row.id);
    if (trashIds.length === 0) {
      return NextResponse.json({ error: "يمكن الحذف النهائي من السلة فقط" }, { status: 400 });
    }

    const { error: mediaError } = await admin.from("article_media").delete().in("article_id", trashIds);
    if (mediaError) return NextResponse.json({ error: mediaError.message }, { status: 400 });

    const { error: deleteError, count: deleted } = await admin
      .from("articles")
      .delete({ count: "exact" })
      .in("id", trashIds);
    if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 400 });

    await logAudit({
      actor: { id: staff.user.id },
      action: "article.bulk.hard_delete",
      targetTable: "articles",
      targetId: trashIds.join(",").slice(0, 200),
      oldData: { ids: trashIds.length, status: "trash" },
      newData: { deleted: deleted ?? trashIds.length },
      request,
    });

    return NextResponse.json({
      ok: true,
      affected: deleted ?? trashIds.length,
      skipped: ids.length - trashIds.length,
    });
  }

  let update: Record<string, unknown>;
  switch (articleAction) {
    case "publish":
      update = { status: "published", published_at: now, trashed_by: null, trashed_at: null };
      break;
    case "archive":
      update = { status: "archived", archive_reason: "manual", is_breaking: false, breaking_expires_at: null, trashed_by: null, trashed_at: null };
      break;
    case "trash":
      update = { status: "trash", trashed_by: staff.user.id, trashed_at: now };
      break;
    default:
      update = { status: "draft" };
  }

  const { error, count } = await admin
    .from("articles")
    .update(update, { count: "exact" })
    .in("id", allowedIds);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({
    actor: { id: staff.user.id },
    action: `article.bulk.${articleAction}`,
    targetTable: "articles",
    targetId: allowedIds.join(",").slice(0, 200),
    newData: { ids: allowedIds.length, status: update.status ?? null },
    request,
  });

  // أي إجراء على مقالات منشورة بيأثر على الموقع العام — نمسح كاش المقالات كله.
  const touchesPublic = allowedRows.some((row) => row.status === "published");
  if (touchesPublic || articleAction === "publish") {
    await notifyPublicRevalidation({ paths: ["/"], tags: ["articles"] });
  }

  return NextResponse.json({ ok: true, affected: count ?? allowedIds.length, skipped: rows.length - allowedRows.length });
}
