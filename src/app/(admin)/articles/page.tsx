import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { ArticlesBulkManager } from "@/components/ArticlesBulkManager";
import { requireStaff } from "@/lib/auth";
import { listArticles, listCategories } from "@/lib/articles";

export default async function ArticlesPage() {
  const staff = await requireStaff();
  const canSeeAll = staff.permissions["articles.edit"] || staff.permissions["articles.publish"] || staff.permissions["articles.delete"];
  const canCreate = staff.permissions["articles.create"] || staff.permissions["articles.edit"];

  if (!canSeeAll && !canCreate) redirect("/dashboard");

  // الكاتب بيشوف مقالاته بس؛ المحرر/الناشر بيشوفوا الكل.
  const articles = await listArticles(canSeeAll ? {} : { authorId: staff.user.id });
  const categories = await listCategories();

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const canEdit = Boolean(staff.permissions["articles.edit"]);
  const canArchive = canEdit || Boolean(staff.permissions["articles.archive"] || staff.permissions["articles.delete"]);
  // «نقل للسلة» = articles.delete (أو Super Admin). «الحذف النهائي» ما زال من /trash فقط.
  const canTrash = Boolean(staff.permissions["articles.delete"]) || staff.isSuperAdmin;

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">المقالات</h1>
          <p className="mt-1 text-sm text-slate-500">
            {articles.length} مقال{canSeeAll ? "" : " — بتشوف مقالاتك فقط"}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canSeeAll && <Link href="/articles/board" className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">لوحة Kanban</Link>}
          {canCreate && <Link href="/articles/new" className="rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white hover:bg-red-800">+ مقال جديد</Link>}
        </div>
      </div>

      <ArticlesBulkManager
        articles={articles}
        categories={categories}
        siteUrl={siteUrl}
        staffId={staff.user.id}
        canSelect={canArchive || canTrash || Boolean(staff.permissions["articles.publish"] || staff.permissions["articles.edit"] || staff.isSuperAdmin)}
        canPublish={Boolean(staff.permissions["articles.publish"] || staff.isSuperAdmin)}
        canArchive={canArchive || staff.isSuperAdmin}
        canTrash={canTrash}
        canChangeCategory={Boolean(staff.permissions["articles.edit"] || staff.isSuperAdmin)}
      />
    </section>
  );
}
