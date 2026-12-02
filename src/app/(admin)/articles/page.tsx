import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { ArticleRowActions } from "@/components/ArticleRowActions";
import { BulkActionBar, type BulkAction } from "@/components/bulk/BulkActionBar";
import { BulkRowCheckbox } from "@/components/bulk/BulkRowCheckbox";
import { BulkSelectAll } from "@/components/bulk/BulkSelectAll";
import { requireStaff } from "@/lib/auth";
import { ARTICLE_STATUSES, listArticles } from "@/lib/articles";

const statusStyles: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  review: "bg-amber-50 text-amber-700",
  scheduled: "bg-sky-50 text-sky-700",
  published: "bg-emerald-50 text-emerald-700",
  archived: "bg-slate-100 text-slate-400",
};

export default async function ArticlesPage() {
  const staff = await requireStaff();
  const canSeeAll = staff.permissions["articles.edit"] || staff.permissions["articles.publish"] || staff.permissions["articles.delete"];
  const canCreate = staff.permissions["articles.create"] || staff.permissions["articles.edit"];

  if (!canSeeAll && !canCreate) redirect("/dashboard");

  // الكاتب بيشوف مقالاته بس؛ المحرر/الناشر بيشوفوا الكل.
  const articles = await listArticles(canSeeAll ? {} : { authorId: staff.user.id });

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const canEdit = Boolean(staff.permissions["articles.edit"]);
  const canArchive = canEdit || Boolean(staff.permissions["articles.delete"]);
  // «نقل للسلة» = articles.delete (أو Super Admin). «الحذف النهائي» ما زال من /trash فقط.
  const canTrash = Boolean(staff.permissions["articles.delete"]) || staff.isSuperAdmin;

  // الإجراءات الجماعية المتاحة حسب صلاحيات الموظف الحالي (التحقق النهائي على السيرفر).
  const bulkActions: BulkAction[] = [
    ...(staff.permissions["articles.publish"] ? [{ id: "publish", label: "نشر" }] : []),
    ...(canArchive ? [{ id: "archive", label: "أرشفة" }] : []),
    ...(canTrash ? [{ id: "trash", label: "نقل للسلة", danger: true }] : []),
  ];
  const articleIds = articles.map((article) => article.id);

  return (
    <section className="space-y-5 pb-20">
      <AdminBreadcrumbs />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">المقالات</h1>
          <p className="mt-1 text-sm text-slate-500">
            {articles.length} مقال{canSeeAll ? "" : " — بتشوف مقالاتك فقط"}.
          </p>
        </div>
        {canCreate && (
          <Link href="/articles/new" className="rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white hover:bg-red-800">
            + مقال جديد
          </Link>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-right text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="w-10 px-3 py-3">
                <BulkSelectAll ids={articleIds} />
              </th>
              <th className="px-4 py-3 font-bold">العنوان</th>
              <th className="px-4 py-3 font-bold">القسم</th>
              <th className="px-4 py-3 font-bold">الحالة</th>
              <th className="px-4 py-3 font-bold">عاجل</th>
              <th className="px-4 py-3 font-bold">آخر تعديل</th>
              <th className="px-4 py-3 font-bold">إجراء</th>
            </tr>
          </thead>
          <tbody>
            {articles.map((article) => (
              <tr key={article.id} className="border-t border-slate-100 align-top">
                <td className="px-3 py-3">
                  <BulkRowCheckbox id={article.id} label={article.title} />
                </td>
                <td className="max-w-md px-4 py-3">
                  <p className="font-medium leading-6 text-slate-900">{article.title}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-400" dir="ltr">/article/{article.slug}</p>
                </td>
                <td className="px-4 py-3 text-slate-600">{article.categories?.name ?? "—"}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusStyles[article.status] ?? "bg-slate-100 text-slate-600"}`}>
                    {ARTICLE_STATUSES.find((item) => item.value === article.status)?.label ?? article.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {article.is_breaking ? <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">عاجل</span> : <span className="text-slate-300">—</span>}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(article.updated_at).toLocaleString("ar-EG")}</td>
                <td className="px-4 py-3">
                  <ArticleRowActions
                    articleId={article.id}
                    slug={article.slug}
                    status={article.status}
                    siteUrl={siteUrl}
                    canArchive={canArchive || article.author_id === staff.user.id}
                    canTrash={canTrash}
                  />
                </td>
              </tr>
            ))}
            {articles.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  لا توجد مقالات بعد.{canCreate ? " ابدأ بمقال جديد." : ""}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {bulkActions.length > 0 && <BulkActionBar entity="articles" entityLabel="مقال" actions={bulkActions} />}
    </section>
  );
}
