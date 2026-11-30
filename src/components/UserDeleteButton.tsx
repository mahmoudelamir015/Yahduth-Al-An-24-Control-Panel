"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";

/**
 * حذف موظف — بيعرض modal تأكيد قبل الإرسال بدل window.confirm.
 * الفورم بيعمل POST إلى /api/users/[id]/actions، والـ API نفسه
 * بيتحقق من users.manage + يحمي آخر سوبر أدمن.
 */
export function UserDeleteButton({ userId, userName }: { userId: string; userName: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 font-bold text-red-700 hover:underline"
        title="حذف الموظف نهائيًا"
      >
        <Trash2 size={14} /> حذف
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`delete-user-${userId}`}
          onClick={() => !busy && setOpen(false)}
        >
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <h3 id={`delete-user-${userId}`} className="text-base font-bold text-slate-900">
              حذف الموظف؟
            </h3>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              هيتم حذف حساب <span className="font-bold">{userName}</span> نهائيًا مع صلاحياته، ومش هيقدر يسجّل دخول تاني.
              للإيقاف المؤقت استخدم «إيقاف» بدل الحذف.
            </p>
            <form
              action={`/api/users/${userId}/actions`}
              method="post"
              className="mt-5 flex gap-2"
              onSubmit={() => setBusy(true)}
            >
              <input type="hidden" name="action" value="delete" />
              <button
                type="submit"
                disabled={busy}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-red-700 font-bold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} نعم، احذف
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={busy}
                className="h-10 flex-1 rounded-lg border border-slate-300 font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                إلغاء
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
