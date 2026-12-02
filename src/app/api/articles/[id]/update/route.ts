import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { plainText, slugify, toSiteContent, type ArticleRow, type ContentNode } from "@/lib/articles";
import { sanitizeArticleContent } from "@/lib/sanitize";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";

const STATUSES = ["draft", "review", "scheduled", "published", "archived"] as const;

/** نفس منطق الإدخال: نقبل مستند المحرر `{ type: "doc", content: [...] }` أو مصفوفة عقد. */
function parseContentWrapper(raw: unknown, fallback: ContentNode[]): ContentNode[] {
  const toNodes = (value: unknown): ContentNode[] => {
    if (Array.isArray(value)) return value as ContentNode[];
    if (value && typeof value === "object") {
      const doc = value as { type?: string; content?: unknown };
      if (doc.type === "doc" && Array.isArray(doc.content)) return doc.content as ContentNode[];
    }
    return fallback;
  };
  if (typeof raw === "string" && raw.trim()) {
    try {
      return toNodes(JSON.parse(raw));
    } catch {
      return fallback;
    }
  }
  return toNodes(raw);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const { id } = await params;

  const admin = supabaseAdmin();
  const { data: article } = await admin.from("articles").select("id,title,slug,author_id,status,published_at,category_id,is_breaking").eq("id", id).maybeSingle();
  if (!article) return NextResponse.json({ error: "المقال غير موجود" }, { status: 404 });

  const row = article as Pick<ArticleRow, "id" | "slug" | "author_id" | "status" | "published_at">;
  const isOwner = row.author_id === staff.user.id;
  const canEditAny = staff.permissions["articles.edit"];
  if (!canEditAny && !(isOwner && staff.permissions["articles.create"])) {
    return NextResponse.json({ error: "غير مصرح بتعديل المقال" }, { status: 403 });
  }

  const form = await request.formData();
  const title = String(form.get("title") ?? "").trim();
  const categoryId = String(form.get("categoryId") ?? "").trim();
  const statusInput = String(form.get("status") ?? row.status);
  const status = (STATUSES as readonly string[]).includes(statusInput) ? statusInput : row.status;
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

  const canPublish = Boolean(staff.permissions["articles.publish"] || staff.isSuperAdmin);
  if (status === "published" && !canPublish) {
    return NextResponse.json({ error: "ليس لديك صلاحية النشر (articles.publish)" }, { status: 403 });
  }
  if (status === "scheduled" && !staff.permissions["articles.schedule"] && !canPublish) {
    return NextResponse.json({ error: "ليس لديك صلاحية جدولة المقالات" }, { status: 403 });
  }
  if (status === "archived" && !staff.permissions["articles.archive"] && !canPublish) {
    return NextResponse.json({ error: "ليس لديك صلاحية أرشفة المقالات" }, { status: 403 });
  }
  if ((isBreaking || isHeadline) && !staff.permissions["articles.feature"] && !canPublish) {
    return NextResponse.json({ error: "ليس لديك صلاحية تعيين عاجل أو مانشيت" }, { status: 403 });
  }

  const { data: currentFull } = await admin.from("articles").select("content").eq("id", id).maybeSingle();
  const fallbackContent = (currentFull?.content ?? []) as ContentNode[];
  const content = parseContentWrapper(form.get("content"), fallbackContent);

  const slugInput = String(form.get("slug") ?? "").trim();
  const slug = slugInput ? slugify(slugInput) || row.slug : row.slug;
  const excerpt = excerptInput || plainText(content).slice(0, 180);
  const siteContent = toSiteContent(sanitizeArticleContent(content) as ContentNode[]);

  // جدولة / نشر: لو وقت الجدولة عدى، ننشره فوراً؛ ولو خرج من الجدولة نمسح الموعد.
  const scheduledIso = scheduledAt ? new Date(scheduledAt).toISOString() : null;
  let publishedAt: string | null = row.published_at;
  if (status === "published") {
    publishedAt = row.published_at ?? new Date().toISOString();
  } else if (status === "scheduled" && scheduledIso && new Date(scheduledIso).getTime() <= Date.now()) {
    publishedAt = scheduledIso;
  }

  const { error } = await admin
    .from("articles")
    .update({
      title,
      slug,
      content: siteContent,
      category_id: categoryId,
      status,
      is_breaking: isBreaking,
      is_headline: isHeadline,
      breaking_expires_at: isBreaking && breakingExpiresAt ? new Date(breakingExpiresAt).toISOString() : null,
      scheduled_at: status === "scheduled" ? scheduledIso : null,
      published_at: publishedAt,
      cover_image_url: coverImageUrl || null,
      cover_image_alt: coverImageAlt || title,
      image_caption: imageCaption || null,
      excerpt,
    })
    .eq("id", id);

  if (error) {
    const message = error.code === "23505" ? "الرابط (slug) مستخدم بالفعل — غيّره" : error.message;
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const pendingMediaRaw = form.get("pendingMedia");
  if (typeof pendingMediaRaw === "string") {
    try {
      const mediaIds = [...new Set((JSON.parse(pendingMediaRaw) as unknown[]).filter((value): value is string => typeof value === "string"))];
      if (mediaIds.length) {
        const { error: mediaError } = await admin.from("article_media").upsert(
          mediaIds.map((mediaId, position) => ({ article_id: id, media_id: mediaId, position })),
          { onConflict: "article_id,media_id" },
        );
        if (mediaError) return NextResponse.json({ error: mediaError.message }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: "قائمة الوسائط المرتبطة غير صالحة" }, { status: 400 });
    }
  }

  await logAudit({
    actor: { id: staff.user.id },
    action: row.status === status ? "article.update" : `article.status.${status}`,
    targetTable: "articles",
    targetId: id,
    oldData: { title: article.title, slug: article.slug, status: row.status, category_id: article.category_id, is_breaking: article.is_breaking },
    newData: { title, slug, status, category_id: categoryId, is_breaking: isBreaking },
    request,
  });

  // إشعار الموقع العام: لو المقال انتقل لحالة منشور، أو كان منشوراً وعدّلناه،
  // لازم الصفحة الرئيسية ورابط المقال يتجددوا فوراً.
  if (status === "published" || row.status === "published") {
    await notifyPublicRevalidation({ slug: row.slug, tags: ["articles"] });
  }

  const redirectUrl = `/articles/edit/${id}?saved=1`;
  if (request.headers.get("accept")?.includes("application/json")) {
    return NextResponse.json({ ok: true, redirectUrl });
  }
  return redirectTo(request, redirectUrl);
}
