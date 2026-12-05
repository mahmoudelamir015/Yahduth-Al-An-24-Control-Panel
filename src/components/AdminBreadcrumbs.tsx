"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, House } from "lucide-react";

interface Crumb {
  label: string;
  href?: string;
}

const STATIC_CRUMBS: Record<string, Crumb[]> = {
  dashboard: [{ label: "الرئيسية", href: "/dashboard" }, { label: "لوحة التحكم" }],
  articles: [
    { label: "الرئيسية", href: "/dashboard" },
    { label: "المقالات", href: "/articles" },
  ],
  users: [
    { label: "الرئيسية", href: "/dashboard" },
    { label: "إدارة الموظفين", href: "/users" },
  ],
  pages: [
    { label: "الرئيسية", href: "/dashboard" },
    { label: "إدارة الصفحات" },
  ],
  messages: [
    { label: "الرئيسية", href: "/dashboard" },
    { label: "رسائل اتصل بنا" },
  ],
  settings: [
    { label: "الرئيسية", href: "/dashboard" },
    { label: "الإعدادات", href: "/settings" },
  ],
};

/** يرجع المسار + زر الرجوع حسب مكان الصفحة الحالية في لوحة التحكم. */
function crumbsFor(pathname: string): { trail: Crumb[]; back: string } {
  const parts = pathname.split("/").filter(Boolean);
  const [root, second] = parts;
  const base = STATIC_CRUMBS[root ?? ""] ?? [{ label: "الرئيسية", href: "/dashboard" }, { label: pathname }];
  const trail = [...base];
  let back = parts.length > 1 ? `/${parts.slice(0, -1).join("/")}` : "/dashboard";

  if (root === "articles") {
    if (second === "new") {
      trail.push({ label: "إضافة مقال" });
    } else if (second === "edit") {
      trail.push({ label: "تعديل مقال" });
    }
    if (second === "new" || second === "edit") back = "/articles";
  } else if (root === "users" && parts[1] !== undefined) {
    trail.push({ label: "إضافة / تعديل موظف" });
  } else if (root === "settings" && second === "appearance") {
    trail.push({ label: "المظهر والألوان" });
  } else if (root === "settings" && second === "nabd") {
    trail.push({ label: "إدارة نبض اليوم" });
  }

  // الرجوع للصفحة الأب — لو احنا في الجذر نرجع للوحة التحكم.
  if (back === pathname || back === "/") back = "/dashboard";
  return { trail, back };
}

/**
 * شريط تنقل (Breadcrumbs) أعلى كل صفحة في لوحة التحكم + زر رجوع.
 * بيشتغل على usePathname، فمش محتاج تمرير بيانات من أي صفحة.
 */
export function AdminBreadcrumbs() {
  const pathname = usePathname() ?? "/dashboard";
  const router = useRouter();
  const { trail, back } = crumbsFor(pathname);

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="مسار التنقل">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-slate-500">
          {trail.map((crumb, index) => {
            const last = index === trail.length - 1;
            return (
              <li key={`${crumb.label}-${index}`} className="flex items-center gap-1.5">
                {index > 0 && <ChevronLeft size={14} className="text-slate-300" aria-hidden />}
                {index === 0 && <House size={15} className="text-slate-400" aria-hidden />}
                {crumb.href && !last ? (
                  <Link href={crumb.href} className="transition-colors hover:text-red-700">
                    {crumb.label}
                  </Link>
                ) : (
                  <span className={last ? "font-bold text-slate-900" : ""} aria-current={last ? "page" : undefined}>
                    {crumb.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <button
        type="button"
        onClick={() => router.push(back)}
        className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-red-700"
      >
        <ChevronRight size={16} aria-hidden />
        <span>رجوع</span>
      </button>
    </div>
  );
}
