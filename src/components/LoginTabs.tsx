"use client";

import { useState } from "react";
import { PasswordField } from "@/components/PasswordField";

type Tab = "email" | "phone";

/**
 * تبويبان في شاشة الدخول:
 *   • البريد الإلكتروني + كلمة المرور (زي الأول — للمدير العام والإدارة).
 *   • رقم الموبايل + كلمة المرور (للموظفين).
 *
 * كل تبويب فورم مستقل بيتبعت لـ /api/auth/login، والمسار بيتحقق من الرقم
 * ويطبّعه لصيغة دولية قبل signInWithPassword. مفيش دخول برقم من غير كلمة مرور.
 */
export function LoginTabs({ initialTab = "email" }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);

  const tabClass = (active: boolean) =>
    `rounded-md px-3 py-2 text-sm font-bold transition-colors ${
      active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
    }`;

  return (
    <div>
      <div role="tablist" aria-label="طريقة الدخول" className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
        <button type="button" role="tab" aria-selected={tab === "email"} onClick={() => setTab("email")} className={tabClass(tab === "email")}>
          البريد الإلكتروني
        </button>
        <button type="button" role="tab" aria-selected={tab === "phone"} onClick={() => setTab("phone")} className={tabClass(tab === "phone")}>
          رقم الموبايل
        </button>
      </div>

      {tab === "email" ? (
        <form action="/api/auth/login" method="post">
          <input type="hidden" name="mode" value="email" />
          <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="email">البريد الإلكتروني</label>
          <input id="email" name="email" type="email" required dir="ltr" autoComplete="email" className="field mb-4 text-left" />
          <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="password">كلمة المرور</label>
          <PasswordField />
          <button type="submit" className="h-11 w-full rounded-lg bg-red-700 font-bold text-white transition hover:bg-red-800">دخول</button>
        </form>
      ) : (
        <form action="/api/auth/login" method="post">
          <input type="hidden" name="mode" value="phone" />
          <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="phone">رقم الموبايل</label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            dir="ltr"
            inputMode="tel"
            autoComplete="tel"
            placeholder="01012345678"
            className="field mb-4 text-left"
          />
          <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="password">كلمة المرور</label>
          <PasswordField />
          <button type="submit" className="h-11 w-full rounded-lg bg-red-700 font-bold text-white transition hover:bg-red-800">دخول</button>
          <p className="mt-3 text-center text-xs text-slate-500">الدخول برقم الموبايل متاح للموظفين. المدير العام يدخل بالبريد الإلكتروني.</p>
        </form>
      )}
    </div>
  );
}
