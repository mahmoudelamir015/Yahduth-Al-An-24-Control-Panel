import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { ArticleFormLazy } from "@/components/ArticleFormLazy";
import { requireStaff } from "@/lib/auth";
import { listCategories } from "@/lib/articles";

export default async function NewArticlePage() {
  const staff = await requireStaff();
  if (!staff.permissions["articles.create"]) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-2xl font-bold text-slate-900">مقال جديد</h1>
        <p className="mt-2 text-slate-500">ليس لديك صلاحية articles.create لإنشاء مقال.</p>
      </section>
    );
  }

  const categories = await listCategories();
  if (categories.length === 0) redirect("/articles");

  const canPublish = Boolean(staff.permissions["articles.publish"]);
  const canSchedule = Boolean(staff.permissions["articles.schedule"] || canPublish);
  const canArchive = Boolean(staff.permissions["articles.archive"] || canPublish);
  const canFeature = Boolean(staff.permissions["articles.feature"] || canPublish);
  const canUpload = Boolean(staff.permissions["media.upload"] || staff.permissions["articles.create"]);

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">مقال جديد</h1>
          <p className="mt-1 text-sm text-slate-500">العنوان والرابط والقسم والحالة — والمحتوى بمحرر عربي RTL.</p>
        </div>
        <Link href="/articles" className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
          رجوع للمقالات
        </Link>
      </div>

      <ArticleFormLazy
        mode="create"
        categories={categories.map(({ id, name }) => ({ id, name }))}
        initial={{
          title: "",
          slug: "",
          categoryId: categories[0]?.id ?? "",
          status: "draft",
          isBreaking: false,
          breakingExpiresAt: "",
          scheduledAt: "",
          coverImageUrl: "",
          coverImageAlt: "",
          imageCaption: "",
          isHeadline: false,
          content: null,
        }}
        canPublish={canPublish}
        canSchedule={canSchedule}
        canArchive={canArchive}
        canFeature={canFeature}
        canUpload={canUpload}
        canEditContent
      />
    </section>
  );
}
