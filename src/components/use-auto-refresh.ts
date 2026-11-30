"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * مزامنة لحظية بين لوحة التحكم والموقع.
 *
 * المشكلة: الصفحات Server Components وبتتقري من كاش Next (ISR) + كاش Supabase،
 * فلما يتحرر مقال من تاب تاني أو من الموقع، الجدول في اللوحة يفضل قديم.
 *
 * الحل (خفيف، بدون WebSocket):
 *   • استماع لحدث `visibilitychange` → أول ما ترجع للتاب نعمل router.refresh().
 *   • استماع لبث الأحداث الداخلية (save/delete/archive من صفحات اللوحة).
 *   • polling كل 30 ثانية بس لما التاب ظاهر — عشان نلتقط أي تغيير خارجي.
 */
const REFRESH_INTERVAL_MS = 30_000;
export const ADMIN_DATA_CHANGED = "admin-data-changed";

export function useAutoRefresh() {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const refresh = () => router.refresh();

    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };

    const start = () => {
      if (timer) return;
      timer = setInterval(() => {
        if (document.visibilityState === "visible") refresh();
      }, REFRESH_INTERVAL_MS);
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(ADMIN_DATA_CHANGED, refresh);
    start();

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(ADMIN_DATA_CHANGED, refresh);
      if (timer) clearInterval(timer);
    };
  }, [router]);
}

/** ينادى بعد أي عملية ناجحة (حفظ/حذف/أرشفة) عشان كل الصفحات المفتوحة تتحدث. */
export function notifyDataChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(ADMIN_DATA_CHANGED));
}
