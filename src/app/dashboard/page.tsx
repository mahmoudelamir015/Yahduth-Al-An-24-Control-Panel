import { BarChart3, CalendarClock, Eye, FileCheck2, FileText } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { AnalyticsChartsLazy } from "@/components/AnalyticsChartsLazy";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { AdminShell } from "@/components/AdminShell";
import { roleLabel } from "@/lib/permissions";
import { panelLogoUrl } from "@/lib/panel-logo";

type Analytics = { articles_total: number; articles_published: number; views_total: number; views_today: number; daily_views: { date: string; views: number }[]; category_distribution: { name: string; value: number }[]; article_views: { id: string; title: string; slug: string; views: number }[]; traffic_sources: { source: string; views: number }[] };
const emptyAnalytics: Analytics = { articles_total: 0, articles_published: 0, views_total: 0, views_today: 0, daily_views: [], category_distribution: [], article_views: [], traffic_sources: [] };
const formatNumber = new Intl.NumberFormat("ar-EG");

export default async function DashboardPage() {
  const staff = await requireStaff();
  const role = staff.profile.roles as unknown as { name: string; slug: string } | null;
  // السوبر أدمن بيشوف كل حاجة، زي باقي الصفحات (media / articles / users).
  const canViewAnalytics = Boolean(staff.permissions["analytics.view"] || staff.isSuperAdmin);
  const panelLogo = await panelLogoUrl();
  const admin = supabaseAdmin();
  const [{ data, error }, drafts, reviews] = await Promise.all([
    canViewAnalytics ? admin.rpc("dashboard_analytics") : Promise.resolve({ data: null, error: null }),
    admin.from("articles").select("id", { count: "exact", head: true }).eq("status", "draft"),
    admin.from("articles").select("id", { count: "exact", head: true }).eq("status", "review"),
  ]);
  const analytics = error || !data ? emptyAnalytics : data as Analytics;
  // لو الصلاحية موجودة والدالة رجّعت خطأ، بنوريه بدل ما الأرقام تفضل أصفار.
  const analyticsError = canViewAnalytics && error ? error.message : null;
  const name = staff.profile.full_name || staff.profile.email;
  const lastLogin = staff.user.last_sign_in_at
    ? new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(staff.user.last_sign_in_at))
    : "أول تسجيل دخول";
  const cards = [
    { label: "إجمالي المقالات", value: analytics.articles_total, icon: FileText, tone: "bg-red-50 text-red-700" },
    { label: "المقالات المنشورة", value: analytics.articles_published, icon: FileCheck2, tone: "bg-emerald-50 text-emerald-700" },
    { label: "زيارات اليوم", value: analytics.views_today, icon: Eye, tone: "bg-sky-50 text-sky-700" },
    { label: "إجمالي الزيارات", value: analytics.views_total, icon: BarChart3, tone: "bg-violet-50 text-violet-700" },
  ];

  return <AdminShell fullName={staff.profile.full_name || staff.profile.email} avatarUrl={staff.profile.avatar_url} roleName={roleLabel(role)} permissions={staff.permissions} panelLogo={panelLogo}><section className="space-y-6">
    <AdminBreadcrumbs />
    <article className="flex flex-col gap-5 rounded-2xl border border-red-100 bg-gradient-to-l from-red-50 via-white to-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div><h1 className="text-2xl font-extrabold text-slate-900">أهلاً بك، {name} 👋</h1><p className="mt-2 flex items-center gap-2 text-sm text-slate-500"><CalendarClock size={16} className="text-red-600" />آخر تسجيل دخول: {lastLogin}</p></div>
      <p className="rounded-xl bg-white px-4 py-3 text-sm leading-7 text-slate-600 shadow-sm ring-1 ring-slate-100">عندك <strong className="text-slate-900">{formatNumber.format(drafts.count ?? 0)}</strong> مقالات مسودة، و <strong className="text-slate-900">{formatNumber.format(reviews.count ?? 0)}</strong> في المراجعة.</p>
    </article>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, icon: Icon, tone }) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-3xl font-extrabold text-slate-900">{formatNumber.format(value)}</p></div><span className={`flex h-11 w-11 items-center justify-center rounded-xl ${tone}`}><Icon size={22} /></span></div></article>)}</div>
    {!canViewAnalytics ? (
      <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">عرض الإحصائيات التفصيلية متاح لمن لديه صلاحية analytics.view.</p>
    ) : analyticsError ? (
      <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">تعذر تحميل الإحصائيات: {analyticsError}</p>
    ) : (
      <AnalyticsChartsLazy dailyViews={analytics.daily_views} categories={analytics.category_distribution} trafficSources={analytics.traffic_sources} />
    )}
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="font-bold text-slate-900">مشاهدات المقالات</h2><span className="text-xs text-slate-500">الأكثر مشاهدة</span></div>
      {!canViewAnalytics ? <p className="px-5 py-10 text-center text-sm text-slate-500">قائمة أكثر المقالات مشاهدة متاحة لمن لديه صلاحية analytics.view.</p> : analytics.article_views.length > 0 ? <div className="overflow-x-auto"><table className="w-full text-right text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3 font-bold">المقال</th><th className="px-5 py-3 font-bold">المشاهدات</th></tr></thead><tbody>{analytics.article_views.map((article) => <tr key={article.id} className="border-t border-slate-100"><td className="px-5 py-3 font-medium text-slate-800">{article.title}</td><td className="px-5 py-3 font-bold text-slate-600">{formatNumber.format(article.views)}</td></tr>)}</tbody></table></div> : <p className="px-5 py-10 text-center text-sm text-slate-500">لا توجد مشاهدات مسجلة حتى الآن.</p>}
    </section>
  </section></AdminShell>;
}
