import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { plainText, slugify, toSiteContent, type ContentNode } from "@/lib/articles";
import { sanitizeArticleContent } from "@/lib/sanitize";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";

/**
 * الحالات المسموح إنشاء مقال بها مباشرة.
 * «trash» مستبعد عمداً: المقال البينتهي في السلة لازم يمر على أرشيف أولاً،
 * والحذف بيتسجل في /api/articles/[id]/delete و /api/trash، مش من الإدخال.
 */
const CREATE_STATUSES = ["draft", "review", "scheduled"] as const;

/**
 * تحويل محتوى JSON (من المحرر) إلى مصفوفة عقد.
 * المحرر (Tiptap) بيبعت مستند كامل `{ type: "doc", content: [...] }`، والـ API
 * كان بيستنى مصفوفة مباشرة → بيرجع [] والرد "المقال فاضي". بنقبل الشكلين.
 */
function parseContent(raw: unknown): ContentNode[] {
  const toNodes = (value: unknown): ContentNode[] => {
    if (Array.isArray(value)) return value as ContentNode[];
    if (value && typeof value === "object") {
      const doc = value as { type?: string; content?: unknown };
      if (doc.type === "doc" && Array.isArray(doc.content)) return doc.content as ContentNode[];
    }
    return [];
  };
  if (typeof raw === "string" && raw.trim()) {
    try {
      return toNodes(JSON.parse(raw));
    } catch {
      return [];
    }
  }
  return toNodes(raw);
}

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["articles.create"]) {
    return NextResponse.json({ error: "ليس لديك صلاحية إنشاء المقالات" }, { status: 403 });
  }

  const form = await request.formData();
  const title = String(form.get("title") ?? "").trim();
  const content = parseContent(form.get("content"));
  const categoryId = String(form.get("categoryId") ?? "").trim();
  const statusInput = String(form.get("status") ?? "draft");
  const canPublish = Boolean(staff.permissions["articles.publish"] || staff.isSuperAdmin);
  const canSchedule = Boolean(staff.permissions["articles.schedule"] || canPublish);
  const canArchive = Boolean(staff.permissions["articles.archive"] || canPublish);
  const allowedStatuses: readonly string[] = [
    ...CREATE_STATUSES.filter((value) => value !== "scheduled" || canSchedule),
    ...(canPublish ? ["published"] : []),
    ...(canArchive ? ["archived"] : []),
  ];
  const status = allowedStatuses.includes(statusInput) ? statusInput : "draft";
  const isBreaking = form.get("isBreaking") === "on";
  const breakingExpiresAt = String(form.get("breakingExpiresAt") ?? "").trim();
  const scheduledAt = String(form.get("scheduledAt") ?? "").trim();
  const coverImageUrl = String(form.get("coverImageUrl") ?? "").trim();
  const coverImageAlt = String(form.get("coverImageAlt") ?? "").trim();
  const imageCaption = String(form.get("imageCaption") ?? "").trim();
  const isHeadline = form.get("isHeadline") === "on";
  const excerptInput = String(form.get("excerpt") ?? "").trim();

  if (!title) return NextResponse.json({ error: "العنوان مطلوب" }, { status: 400 });
  if (!categoryId) return NextResponse.json({ error: "اختر القسم" }, { status: 400 });
  if (content.length === 0) return NextResponse.json({ error: "المقال فاضي — اكتب المحتوى الأول" }, { status: 400 });

  // التحقق من الصلاحيات: الكاتب لا ينشر أو يجعل الخبر عاجلاً.
  if (status === "published" && !canPublish) {
    return NextResponse.json({ error: "ليس لديك صلاحية النشر (articles.publish)" }, { status: 403 });
  }
  if (status === "scheduled" && !canSchedule) {
    return NextResponse.json({ error: "ليس لديك صلاحية جدولة المقالات" }, { status: 403 });
  }
  if (status === "archived" && !canArchive) {
    return NextResponse.json({ error: "ليس لديك صلاحية أرشفة المقالات" }, { status: 403 });
  }
  if ((isBreaking || isHeadline) && !staff.permissions["articles.feature"] && !canPublish) {
    return NextResponse.json({ error: "ليس لديك صلاحية تعيين خبر عاجل أو مانشيت" }, { status: 403 });
  }

  const admin = supabaseAdmin();
  const requestedSlug = slugify(String(form.get("slug") ?? "").trim() || title);
  const baseSlug = requestedSlug;
  let slug = baseSlug;

  const excerpt = excerptInput || plainText(content).slice(0, 180);
  const siteContent = toSiteContent(sanitizeArticleContent(content) as ContentNode[]);

  const insertPayload = {
    title,
    content: siteContent,
    category_id: categoryId,
    status,
    is_breaking: isBreaking,
    is_headline: isHeadline,
    breaking_expires_at: isBreaking && breakingExpiresAt ? new Date(breakingExpiresAt).toISOString() : null,
    scheduled_at: status === "scheduled" && scheduledAt ? new Date(scheduledAt).toISOString() : null,
    published_at: status === "published" ? new Date().toISOString() : null,
    cover_image_url: coverImageUrl || null,
    cover_image_alt: coverImageAlt || title,
    image_caption: imageCaption || null,
    excerpt,
    author_id: staff.user.id,
  };

  // تعقيم المحتوى قبل الحفظ
  try {
    await sanitizeArticleContent(insertPayload);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "خطأ غير معروف";
    return NextResponse.json({ error: "فشل تعقيم المحتوى: " + message }, { status: 400 });
  }

  // إعادة المحاولة مع لاحقة رقمية لو الـ slug مستخدم.
  let lastError: string | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data, error } = await admin
      .from("articles")
      .insert({ ...insertPayload, slug })
      .select("id, slug")
      .maybeSingle();

    if (!error && data) {
      await linkPendingMedia(admin, data.id, form.get("pendingMedia"));
      await logAudit({
        actor: { id: staff.user.id },
        action: "article.create",
        targetTable: "articles",
        targetId: data.id,
        newData: { title, slug: data.slug, status, category_id: categoryId, is_breaking: isBreaking },
        request,
      });
      // إشعار الموقع العام: مسودة → ما نمسحش الكاش. منشور → لازم يظهر فوراً.
      if (status === "published") {
        await notifyPublicRevalidation({ slug: data.slug, tags: ["articles"] });
      }
      const redirectUrl = `/articles/edit/${data.id}?created=1`;
      if (request.headers.get("accept")?.includes("application/json")) {
        return NextResponse.json({ ok: true, redirectUrl });
      }
      return redirectTo(request, redirectUrl);
    }
    lastError = error?.message ?? "تعذر حفظ المقال";
    if (error?.code !== "23505") break;
    slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
  }

  return NextResponse.json({ error: lastError }, { status: 400 });
}

/** ربط الوسائط اللي اترفعت قبل أول حفظ: media ids مرسلة كـ JSON. */
async function linkPendingMedia(
  admin: ReturnType<typeof supabaseAdmin>,
  articleId: string,
  raw: FormDataEntryValue | null,
) {
  if (!raw || typeof raw !== "string") return;
  let ids: unknown;
  try {
    ids = JSON.parse(raw);
  } catch {
    return;
  }
  const list = Array.isArray(ids) ? [...new Set(ids.filter((id): id is string => typeof id === "string"))] : [];
  if (list.length === 0) return;
  const rows = list.map((mediaId, index) => ({ article_id: articleId, media_id: mediaId, position: index }));
  await admin.from("article_media").upsert(rows, { onConflict: "article_id,media_id" });
}
