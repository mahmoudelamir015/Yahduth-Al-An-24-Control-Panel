"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

/**
 * حقل كلمة المرور مع زر إظهار/إخفاء.
 * الزر شفاف وبيغطي الجزء الشمال من الحقل بس، والنص بيفضل ظاهر لآخر الحقل
 * حتى لو كلمة المرور طويلة (prev padding + min-width على الزر).
 */
export function PasswordField() {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative mb-6" dir="ltr">
      <input
        id="password"
        name="password"
        type={visible ? "text" : "password"}
        required
        autoComplete="current-password"
        className="h-11 w-full rounded-lg border border-slate-300 px-3 text-left outline-none focus:border-red-600"
        style={{ paddingRight: "3rem" }}
      />
      <button
        type="button"
        aria-label={visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
        aria-pressed={visible}
        title={visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
        onClick={() => setVisible((current) => !current)}
        className="absolute top-0 right-0 flex h-11 w-11 shrink-0 items-center justify-center rounded-r-lg text-slate-500 hover:bg-slate-50 hover:text-slate-800"
      >
        {visible ? <EyeOff size={19} /> : <Eye size={19} />}
      </button>
    </div>
  );
}
