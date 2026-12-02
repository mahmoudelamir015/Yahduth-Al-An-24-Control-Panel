import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { ArticleFormLazy } from "@/components/ArticleFormLazy";
import { requireStaff } from "@/lib/auth";
import { getArticle, listCategories } from "@/lib/articles";

/** تحويل ISO إلى قيمة مناسبة لـ datetime-local (بالتوقيت المحلي للسيرفر). */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default async function EditArticlePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; created?: string }>;
}) {
  const staff = await requireStaff();
  const { id } = await params;
  const { saved, created } = await searchParams;

  const article = await getArticle(id);
  if (!article) notFound();

  const isOwner = article.author_id === staff.user.id;
  const canEditAny = staff.permissions["articles.edit"];
  if (!canEditAny && !isOwner) redirect("/articles");
  if (article.status === "published" && !canEditAny) redirect("/articles");

  const categories = await listCategories();
  const canPublish = Boolean(staff.permissions["articles.publish"]);
  const canSchedule = Boolean(staff.permissions["articles.schedule"] || canPublish);
  const canArchive = Boolean(staff.permissions["articles.archive"] || canPublish);
  const canFeature = Boolean(staff.permissions["articles.feature"] || canPublish);
  const canUpload = Boolean(staff.permissions["media.upload"] || staff.permissions["articles.edit"] || staff.permissions["articles.create"]);

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">تعديل المقال</h1>
          <p className="mt-1 text-sm text-slate-500">
            آخر تعديل: {new Date(article.updated_at).toLocaleString("ar-EG")} — {article.view_count} مشاهدة
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/articles" className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
            رجوع للمقالات
          </Link>
          <a
            href={`${(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "")}/article/${article.slug}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
          >
            عرض على الموقع
          </a>
        </div>
      </div>

      {(saved || created) && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-700">
          {created ? "تم إنشاء المقال بنجاح." : "تم حفظ التعديلات."}
        </p>
      )}

      <ArticleFormLazy
        mode="edit"
        categories={categories.map(({ id: categoryId, name }) => ({ id: categoryId, name }))}
        initial={{
          id: article.id,
          title: article.title,
          slug: article.slug,
          categoryId: article.category_id ?? "",
          status: article.status,
          isBreaking: article.is_breaking,
          breakingExpiresAt: toLocalInput(article.breaking_expires_at),
          scheduledAt: toLocalInput(article.scheduled_at),
          coverImageUrl: article.cover_image_url ?? "",
          coverImageAlt: article.cover_image_alt ?? "",
          imageCaption: (article as { image_caption?: string | null }).image_caption ?? "",
          isHeadline: (article as { is_headline?: boolean }).is_headline ?? false,
          excerpt: article.excerpt ?? "",
          content: article.content,
        }}
        canPublish={canPublish}
        canSchedule={canSchedule}
        canArchive={canArchive}
        canFeature={canFeature}
        canUpload={canUpload}
        canEditContent={canEditAny || isOwner}
      />
    </section>
  );
}
