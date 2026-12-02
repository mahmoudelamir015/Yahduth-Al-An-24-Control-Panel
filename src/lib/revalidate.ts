/**
 * On-Demand Revalidation helper — تستدعي /api/revalidate في الموقع العام
 * بعد أي تعديل على المقالات أو الأقسام عشان الموقع يظهر التحديث في نفس اللحظة.
 *
 * الفكرة: لوحة التحكم محمية بـ Supabase Auth، لكن API الـ revalidate في الموقع
 * محمي بـ REVALIDATION_SECRET مستقل. نفس القيمة موجودة في Vercel لمشروعَي
 * الموقع ولوحة التحكم. القيمة مش مكتوبة في الكود ولا تتسرّب من الكلاينت أبداً
 * — بتقرأها من process.env وقت التشغيل في الـ API route handler.
 *
 * الاستخدام:
 *   - بعد create/update/delete/archive مقال أو قسم:
 *       await notifyPublicRevalidation({ slug: "article-slug" });
 *   - أو عند تعديل مجموعة مقالات بدون slug معروف:
 *       await notifyPublicRevalidation({ paths: ["/", "/category/tech"] });
 *
 * الفشل ليس نهاية العالم: لو الـ API تعذّر الوصول إليه (مثلاً في Dev)، الكود
 * بيسجّل في الـ console بس مش بيرمي خطأ، لأن إعادة التحقق هي bonus مش متطلب.
 */

const SITE_URL = (process.env["NEXT_PUBLIC_SITE_URL"] ?? process.env["SITE_URL"] ?? "http://localhost:3000").replace(/\/$/, "");
const SECRET = process.env["REVALIDATION_SECRET"] ?? "";

export interface RevalidateOptions {
  /** slug المقال/القسم — بنولّد paths تلقائياً. */
  slug?: string;
  /** مسارات يدوية لازم تتجدد (مثلاً "/" أو "/category/[slug]"). */
  paths?: string[];
  /** tags لازم تنمسح (مثلاً "articles"). */
  tags?: string[];
}

export async function notifyPublicRevalidation(options: RevalidateOptions): Promise<void> {
  if (!SECRET) {
    // لا سر = لوحظ غير معد للـ prod / البيئة ناقصة. نسجل ولا نرمي.
    console.warn("[revalidate] REVALIDATION_SECRET غير مُعرَّف — تم تخطي إشعار الموقع العام.");
    return;
  }
  const payload: Record<string, unknown> = {};
  if (options.slug) payload.slug = options.slug;
  if (options.paths && options.paths.length > 0) payload.paths = options.paths;
  if (options.tags && options.tags.length > 0) payload.tags = options.tags;

  if (Object.keys(payload).length === 0) return;

  try {
    const response = await fetch(`${SITE_URL}/api/revalidate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${SECRET}`,
      },
      body: JSON.stringify(payload),
      // نتجنّب الكاش هنا — كل نداء لازم يوصل لـ handler الموقع مباشرة.
      cache: "no-store",
    });
    if (!response.ok) {
      const error = await response.text().catch(() => "");
      console.error("[revalidate] فشل إشعار الموقع العام:", response.status, error.slice(0, 200));
    }
  } catch (error) {
    console.error("[revalidate] تعذّر الاتصال بـ /api/revalidate:", error instanceof Error ? error.message : error);
  }
}
