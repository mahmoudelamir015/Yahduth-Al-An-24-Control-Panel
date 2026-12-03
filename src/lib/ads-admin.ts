/**
 * منطق إدارة الإعلانات المشترك بين الـ API routes.
 *
 * (مش في route.ts نفسه: Next.js بيرفض أي export زيادة في ملف route.)
 */

export const AD_TYPES = ["image", "video", "adsense"] as const;
export const AD_PLACEMENTS = ["header", "in_article", "sidebar", "footer"] as const;
export type AdType = (typeof AD_TYPES)[number];
export type AdPlacement = (typeof AD_PLACEMENTS)[number];

export const AD_FIELDS =
  "id,title,type,media_url,target_url,placement,start_date,end_date,is_active,views,clicks,created_at";

export interface AdRow {
  id: string;
  title: string | null;
  type: AdType;
  media_url: string | null;
  target_url: string | null;
  placement: AdPlacement;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  views: number;
  clicks: number;
  created_at: string;
}

export function canManageAds(staff: { permissions: Record<string, boolean>; isSuperAdmin: boolean }): boolean {
  return Boolean(staff.permissions["ads.manage"] || staff.isSuperAdmin);
}

/** رابط https صالح فقط — أي حاجة تانية (javascript:, http:, نص) بترجع null. */
export function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** تاريخ ISO أو null. undefined = قيمة غير صالحة. */
export function isoDate(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export interface AdValues {
  title: string | null;
  type: AdType;
  media_url: string | null;
  target_url: string | null;
  placement: AdPlacement;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
}

export function validateAd(input: {
  title?: unknown;
  type?: unknown;
  mediaUrl?: unknown;
  targetUrl?: unknown;
  placement?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  isActive?: unknown;
}): { ok: true; values: AdValues } | { ok: false; error: string } {
  const type = AD_TYPES.find((item) => item === input.type);
  if (!type) return { ok: false, error: "نوع الإعلان غير صحيح" };

  const placement = AD_PLACEMENTS.find((item) => item === input.placement);
  if (!placement) return { ok: false, error: "مكان ظهور الإعلان غير صحيح" };

  const title = typeof input.title === "string" ? input.title.trim().slice(0, 140) : "";
  const mediaUrl = input.mediaUrl ? httpsUrl(input.mediaUrl) : null;
  const targetUrl = input.targetUrl ? httpsUrl(input.targetUrl) : null;

  if (input.mediaUrl && !mediaUrl) return { ok: false, error: "رابط الصورة/الفيديو لازم يكون https صالح" };
  if (input.targetUrl && !targetUrl) return { ok: false, error: "رابط الهدف لازم يكون https صالح" };
  if (type !== "adsense" && !mediaUrl) return { ok: false, error: "ارفع صورة أو فيديو للإعلان" };
  if (type === "adsense" && !targetUrl && !title) return { ok: false, error: "اكتب عنوان للإعلان للتوضيح" };

  const startDate = isoDate(input.startDate);
  const endDate = isoDate(input.endDate);
  if (startDate === undefined) return { ok: false, error: "تاريخ البداية غير صحيح" };
  if (endDate === undefined) return { ok: false, error: "تاريخ النهاية غير صحيح" };
  if (startDate && endDate && new Date(endDate) <= new Date(startDate)) {
    return { ok: false, error: "تاريخ النهاية لازم يكون بعد البداية" };
  }

  return {
    ok: true,
    values: {
      title: title || null,
      type,
      media_url: mediaUrl,
      target_url: targetUrl,
      placement,
      start_date: startDate,
      end_date: endDate,
      is_active: input.isActive !== false,
    },
  };
}
