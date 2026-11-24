"use client";

import Image from "next/image";
import Link from "next/link";
import { LayoutDashboard, Users, Settings, Palette, LogOut, FileText, Mail, Newspaper, Loader2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";

interface Props {
  fullName: string;
  avatarUrl: string | null;
  roleName: string;
  permissions: Record<string, boolean>;
  children: React.ReactNode;
}

export function AdminShell({ fullName, avatarUrl, roleName, permissions, children }: Props) {
  const pathname = usePathname();
  const [loggingOut, setLoggingOut] = useState(false);

  const links = [
    { href: "/dashboard", label: "لوحة التحكم", icon: LayoutDashboard, show: true },
    {
      href: "/articles",
      label: "المقالات",
      icon: Newspaper,
      show: permissions["articles.create"] || permissions["articles.edit"] || permissions["articles.publish"],
    },
    { href: "/users", label: "الموظفون", icon: Users, show: permissions["users.manage"] },
    { href: "/pages", label: "إدارة الصفحات", icon: FileText, show: permissions["settings.manage"] },
    { href: "/messages", label: "رسائل اتصل بنا", icon: Mail, show: permissions["settings.manage"] },
    { href: "/settings", label: "الإعدادات", icon: Settings, show: permissions["settings.manage"] },
    { href: "/settings/appearance", label: "المظهر والألوان", icon: Palette, show: permissions["settings.manage"] },
  ];

  /**
   * الخروج بدون <form>: الفورم كان بيحتوي زر submit في الـ header، وأي ضغطة
   * "حفظ" جوه أي فورم تاني كانت بتترجم كـ submit للـ form الأقرب في الـ DOM
   * (الـ header) → المستخدم بيتطرد لصفحة الدخول بدل ما يحفظ. أركّب logOut دي
   * عشان زر الـ submit في الفورم يفضل دايمًا مربوط بفورم الصح.
   */
  async function logOut() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", redirect: "manual" });
    } catch {
      // لو الاتصال فشل بنعمل hard redirect برضه — الكوكيز هتتمسح من الرد.
    }
    window.location.assign("/login");
  }

  return (
    <div className="min-h-screen bg-slate-100" dir="rtl">
      <aside className="fixed right-0 top-0 z-40 h-screen w-64 border-l border-slate-200 bg-white">
        <div className="flex h-32 items-center justify-center border-b border-slate-200 px-4">
          <Image src="/logo-new.png" alt="لوجو يحدث الآن 24" width={1360} height={768} className="h-auto w-52 mix-blend-multiply" priority />
        </div>
        <nav className="space-y-1 p-3">
          {links.filter((link) => link.show).map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                  active ? "bg-red-50 text-red-700" : "text-slate-700 hover:bg-red-50 hover:text-red-700"
                }`}
              >
                <Icon size={19} /><span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="mr-64 min-h-screen">
        <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white">
              <Image src={avatarUrl || "/logo-new.png"} alt={avatarUrl ? `صورة ${fullName}` : "شعار يحدث الآن 24"} width={44} height={44} unoptimized className={`h-full w-full ${avatarUrl ? "object-cover" : "object-cover mix-blend-multiply"}`} />
            </div>
            <div><p className="font-bold text-slate-900">أهلاً بك، {fullName}</p><p className="text-xs text-slate-500">{roleName}</p></div>
          </div>
          <button
            type="button"
            onClick={() => void logOut()}
            disabled={loggingOut}
            className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-60"
          >
            {loggingOut ? <Loader2 size={17} className="animate-spin" /> : <LogOut size={17} />}
            <span>تسجيل الخروج</span>
          </button>
        </header>
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
