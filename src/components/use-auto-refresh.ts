"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";

/**
 * مزامنة لحظية بين لوحة التحكم والموقع.
 *
 * المشكلة: الصفحات Server Components وبتتقري من كاش Next (ISR) + كاش Supabase،
 * فلما يتحرر مقال من تاب تاني أو من الموقع، الجدول في اللوحة يفضل قديم.
 *
 * يستقبل تغييرات قاعدة البيانات عبر Supabase Realtime، مع تحديث عند الرجوع
 * للتاب والأحداث المحلية بعد الحفظ.
 */
export const ADMIN_DATA_CHANGED = "admin-data-changed";

export function useAutoRefresh() {
  const router = useRouter();

  useEffect(() => {
    const refresh = () => router.refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const supabase = supabaseBrowser();
    let channel = supabase.channel("admin-live-data");
    const tables = ["articles", "categories", "site_settings", "comments", "newsletter_subscribers", "media", "contact_messages", "audit_logs"];
    for (const table of tables) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    }
    channel.subscribe();

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(ADMIN_DATA_CHANGED, refresh);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(ADMIN_DATA_CHANGED, refresh);
      void supabase.removeChannel(channel);
    };
  }, [router]);
}

/** ينادى بعد أي عملية ناجحة (حفظ/حذف/أرشفة) عشان كل الصفحات المفتوحة تتحدث. */
export function notifyDataChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(ADMIN_DATA_CHANGED));
}
