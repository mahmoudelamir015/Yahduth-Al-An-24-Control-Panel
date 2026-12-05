"use client";

import Image from "next/image";
import Link from "next/link";
import { Activity, LayoutDashboard, Users, UserCircle, Settings, Palette, LogOut, FileText, Mail, Newspaper, Loader2, Menu, X, Tags, Archive, Trash2, MessageSquare, Image as ImageIcon, ScrollText, Megaphone } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "@/components/use-auto-refresh";

interface Props {
  fullName: string;
  avatarUrl: string | null;
  roleName: string;
  permissions: Record<string, boolean>;
  /** لوجو اللوحة المخصص (أو الافتراضي) — جاي من السيرفر. */
  panelLogo: string;
  children: React.ReactNode;
}

/**
 * خريطة الـ counts لكل رابط في الـ sidebar.
 * (الـ countKey موجود مباشرة في الـ links array تحت — مرجع للـ API keys).
 */

export function AdminShell({ fullName, avatarUrl, roleName, permissions, panelLogo, children }: Props) {
  const pathname = usePathname();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  /**
   * Counts للـ sidebar (عدد التعليقات المعلقة، عدد المسودات، إلخ).
   * - undefined: لسه ماجبناش (الـ first paint).
   * - Record: بنحدّثه كل 30 ثانية + لما المستخدم يعمل refresh للتاب.
   * - null: فشل التحميل — بنخفي العداد بدل ما نعرض 0 (مش صحيح).
   */
  const [counts, setCounts] = useState<Record<string, number> | null | undefined>(undefined);

  const loadCounts = useCallback(async () => {
    try {
      const response = await fetch("/api/sidebar-counts", { cache: "no-store" });
      if (!response.ok) {
        setCounts(null);
        return;
      }
      const body = (await response.json().catch(() => null)) as { counts?: Record<string, number> } | null;
      setCounts(body?.counts ?? null);
    } catch {
      setCounts(null);
    }
  }, []);

  useEffect(() => {
    // أول paint: بنجيب الـ counts. الـ AdminShell بيظهر على كل صفحات اللوحة،
    // فالـ fetch ده بيجيب data محدثة كل مرة المستخدم ينتقل.
    void loadCounts();
    // تحديث كل 30 ثانية.
    // 120 ثانية بدل 30: كل نداء بيعمل requireStaff + لحد 7 count queries على Supabase.
    const interval = window.setInterval(() => void loadCounts(), 120_000);
    return () => window.clearInterval(interval);
  }, [loadCounts]);

  // مزامنة: refresh عند الرجوع للتاب + كل 30 ثانية والتاب ظاهر.
  useAutoRefresh();

  useEffect(() => setSidebarOpen(false), [pathname]);
  useEffect(() => {
    if (!sidebarOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [sidebarOpen]);

  // القائمة على الموبايل بتتحمل أول ما المستخدم يدوس (مش من أول تحميل الصفحة).

  const links = [
    { href: "/dashboard", label: "لوحة التحكم", icon: LayoutDashboard, show: true, countKey: null },
    { href: "/account", label: "حسابي", icon: UserCircle, show: true, countKey: null },
    {
      href: "/articles",
      label: "المقالات",
      icon: Newspaper,
      show: permissions["articles.create"] || permissions["articles.edit"] || permissions["articles.publish"],
      countKey: "drafts" as const,
    },
    { href: "/categories", label: "الأقسام", icon: Tags, show: Boolean(permissions["categories.manage"] || permissions["categories.create"] || permissions["categories.edit"] || permissions["categories.delete"] || roleName === "مدير عام" || roleName === "Super Admin"), countKey: null },
    { href: "/articles/archived", label: "الأرشيف", icon: Archive, show: Boolean(permissions["archive.view"] || permissions["articles.edit"] || permissions["articles.publish"] || permissions["articles.delete"] || roleName === "مدير عام" || roleName === "Super Admin"), countKey: "archived" as const },
    { href: "/trash", label: "سلة المحذوفات", icon: Trash2, show: Boolean(permissions["trash.view"] || roleName === "مدير عام" || roleName === "Super Admin"), countKey: "trash" as const },
    { href: "/comments", label: "التعليقات", icon: MessageSquare, show: permissions["comments.moderate"], countKey: "commentsPending" as const },
    { href: "/ads", label: "الإعلانات", icon: Megaphone, show: Boolean(permissions["ads.manage"] || roleName === "مدير عام" || roleName === "Super Admin"), countKey: null },
    { href: "/media", label: "مكتبة الوسائط", icon: ImageIcon, show: permissions["media.upload"] || permissions["media.manage"] || permissions["media.delete"] || roleName === "مدير عام" || roleName === "Super Admin", countKey: "media" as const },
    { href: "/audit", label: "سجل العمليات", icon: ScrollText, show: permissions["audit.view"], countKey: null },
    { href: "/users", label: "الموظفون", icon: Users, show: permissions["users.manage"], countKey: null },
    { href: "/pages", label: "الصفحات", icon: FileText, show: Boolean(permissions["pages.manage"] || roleName === "مدير عام" || roleName === "Super Admin"), countKey: null },
    { href: "/messages", label: "رسائل اتصل بنا", icon: Mail, show: permissions["messages.manage"], countKey: "messages" as const },
    { href: "/settings", label: "الإعدادات", icon: Settings, show: permissions["settings.manage"] || permissions["settings.site"] || permissions["settings.maintenance"] || permissions["settings.appearance"], countKey: null },
    { href: "/editorial-board", label: "هيئة التحرير", icon: Users, show: permissions["settings.manage"] || permissions["manage_editorial_board"] || roleName === "مدير عام" || roleName === "Super Admin", countKey: null },
    { href: "/settings/appearance", label: "المظهر والألوان", icon: Palette, show: permissions["settings.manage"] || permissions["settings.appearance"], countKey: null },
    { href: "/settings/nabd", label: "إدارة نبض اليوم", icon: Activity, show: Boolean(permissions["settings.nabd"] || permissions["settings.manage"]), countKey: null },
  ];

  /**
   * الخروج بدون <form>: الفورم كان بيحتوي زر submit في الـ header، وأي ضغطة
   * "حفظ" جوه أي فورم تاني كانت بتترجم كـ submit للـ form الأقرب في الـ DOM
   * (الـ header) → المستخدم بيتطرد لصفحة الدخول بدل ما يحفظ. أركّب logOut دي
   * عشان زر الـ submit في الفورم يفضل دايمًا مربوط بفورم الصح.
   */
  async function logOut() {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
      if (!response.ok) throw new Error("Logout request failed");
      window.location.replace("/login?loggedOut=1");
    } catch {
      setLoggingOut(false);
      setLogoutError("تعذر تسجيل الخروج. حاول مرة أخرى.");
    }
  }

  return (
    <div className="admin-shell min-h-screen" dir="rtl">
      {sidebarOpen && (
        <button type="button" aria-label="إغلاق القائمة" onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" />
      )}
      <aside id="admin-sidebar" className={`glass-strong fixed right-0 top-0 z-50 h-dvh w-[17rem] max-w-[82vw] border-l border-white/50 shadow-xl transition-transform duration-300 lg:z-40 lg:w-64 lg:translate-x-0 lg:shadow-none ${sidebarOpen ? "translate-x-0" : "translate-x-full"}`}>
        <div className="flex h-20 items-center justify-between border-b border-slate-200 px-4 lg:h-32 lg:justify-center">
          <Image src={panelLogo} alt="لوجو يحدث الآن 24" width={1360} height={768} unoptimized className="h-auto w-40 mix-blend-multiply lg:w-52" priority />
          <button type="button" aria-label="إغلاق القائمة" onClick={() => setSidebarOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 lg:hidden"><X size={22} /></button>
        </div>
        <nav className="h-[calc(100dvh-5rem)] space-y-1 overflow-y-auto p-3 lg:h-auto">
          {links.filter((link) => link.show).map(({ href, label, icon: Icon, countKey }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            // بنجيب الـ count من الـ map: لو مش موجود أو <= 0 → نخفيه.
            const count = countKey && counts && counts[countKey] > 0 ? counts[countKey] : null;
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setSidebarOpen(false)}
                className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${active ? "bg-red-50 text-red-700" : "text-slate-700 hover:bg-red-50 hover:text-red-700"}`}
              >
                <Icon size={19} className="shrink-0" />
                <span className="flex-1 truncate">{label}</span>
                {count !== null && (
                  <span
                    aria-label={`${count} ${label}`}
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${active ? "bg-red-700 text-white" : "bg-slate-100 text-slate-600"
                      }`}
                  >
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="min-h-screen lg:mr-64">
        <header className="glass-strong sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/50 px-3 sm:h-20 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button type="button" aria-label="فتح القائمة" aria-controls="admin-sidebar" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(true)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"><Menu size={22} /></button>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white sm:h-11 sm:w-11">
              <Image src={avatarUrl || "/logo-new.png"} alt={avatarUrl ? `صورة ${fullName}` : "شعار يحدث الآن 24"} width={44} height={44} unoptimized className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900 sm:text-base">أهلاً بك، {fullName}</p><p className="truncate text-[11px] text-slate-500 sm:text-xs">{roleName}</p></div>
          </div>
          <button type="button" aria-label="تسجيل الخروج" onClick={() => void logOut()} disabled={loggingOut} className="glass-hover flex h-11 shrink-0 items-center gap-2 rounded-lg border border-white/60 px-2.5 text-sm text-slate-600 hover:bg-white/70 disabled:opacity-60 sm:px-3">
            {loggingOut ? <Loader2 size={17} className="animate-spin" /> : <LogOut size={17} />}<span className="hidden sm:inline">تسجيل الخروج</span>
          </button>
        </header>
        {logoutError && <p role="alert" className="mx-3 mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 sm:mx-6">{logoutError}</p>}
        <main className="min-w-0 p-3 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
