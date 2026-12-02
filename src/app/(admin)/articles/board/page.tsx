import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { ArticleKanbanBoard } from "@/components/ArticleKanbanBoard";
import { requireStaff } from "@/lib/auth";
import { listArticles } from "@/lib/articles";

export default async function ArticlesBoardPage() {
  const staff = await requireStaff();
  const canSeeAll = Boolean(staff.permissions["articles.edit"] || staff.permissions["articles.publish"] || staff.permissions["articles.delete"] || staff.isSuperAdmin);
  const canCreate = Boolean(staff.permissions["articles.create"]);
  if (!canSeeAll && !canCreate) redirect("/dashboard");
  const articles = await listArticles(canSeeAll ? {} : { authorId: staff.user.id });

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <header className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="page-title">لوحة المقالات</h1><p className="page-subtitle">اسحب المقال بين مراحل العمل.</p></div><Link href="/articles" className="btn btn-glass">قائمة المقالات</Link></header>
      <ArticleKanbanBoard articles={articles} canPublish={Boolean(staff.permissions["articles.publish"] || staff.isSuperAdmin)} canSchedule={Boolean(staff.permissions["articles.schedule"] || staff.permissions["articles.publish"] || staff.isSuperAdmin)} canEdit={Boolean(staff.permissions["articles.edit"] || staff.isSuperAdmin)} staffId={staff.user.id} />
    </section>
  );
}