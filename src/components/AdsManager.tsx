"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import type { AdPlacement, AdRow, AdType } from "@/lib/ads-admin";

/**
 * إدارة الإعلانات (إضافة/تعديل/حذف + إحصائيات).
 *
 * • الرفع بيتم من المتصفح مباشرة لـ Cloudinary بتوقيع من السيرفر (الملف
 *   الكبير زي الفيديو مش بيعدّي على الـ serverless).
 * • كل التعديلات بتتحقق تاني على السيرفر (صلاحية + مدخلات) — الواجهة دي
 *   راحة استخدام بس، مش حماية.
 * • موبايل أولاً: كروت بدل جداول، وفورم بعمود واحد.
 */

const PLACEMENT_LABELS: Record<AdPlacement, string> = {
  header: "الهيدر — أعلى كل الصفحات",
  in_article: "داخل المقال — بعد الفقرة التانية",
  sidebar: "الشريط الجانبي — المقال والأقسام",
  footer: "الفوتر — أسفل كل الصفحات",
};

const TYPE_LABELS: Record<AdType, string> = {
  image: "صورة",
  video: "فيديو",
  adsense: "جوجل أدسنس",
};

const RECOMMENDED: Record<AdPlacement, string> = {
  header: "مقاس مقترح 728×90 أو 970×90 (أفقي)",
  in_article: "مقاس مقترح 336×280",
  sidebar: "مقاس مقترح 300×250",
  footer: "مقاس مقترح 728×90 (أفقي)",
};

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

interface FormState {
  id: string | null;
  type: AdType;
  placement: AdPlacement;
  title: string;
  mediaUrl: string;
  targetUrl: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

const EMPTY_FORM: FormState = {
  id: null,
  type: "image",
  placement: "header",
  title: "",
  mediaUrl: "",
  targetUrl: "",
  startDate: "",
  endDate: "",
  isActive: true,
};

/** ISO → قيمة datetime-local بالتوقيت المحلي للمتصفح. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function adStatus(ad: AdRow): { label: string; tone: string } {
  const now = Date.now();
  if (!ad.is_active) return { label: "موقوف", tone: "bg-slate-100 text-slate-600" };
  if (ad.start_date && new Date(ad.start_date).getTime() > now) return { label: "مجدول", tone: "bg-amber-50 text-amber-700" };
  if (ad.end_date && new Date(ad.end_date).getTime() < now) return { label: "منتهي", tone: "bg-rose-50 text-rose-700" };
  return { label: "يعمل الآن", tone: "bg-emerald-50 text-emerald-700" };
}

function ctr(ad: AdRow): string {
  if (!ad.views) return "—";
  return `${((ad.clicks / ad.views) * 100).toFixed(1)}%`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" });
}

export function AdsManager({ ads, canManage }: { ads: AdRow[]; canManage: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const openCreate = useCallback(() => {
    setForm({ ...EMPTY_FORM });
    setError(null);
    setNotice(null);
    setProgress(0);
  }, []);

  const openEdit = useCallback((ad: AdRow) => {
    setForm({
      id: ad.id,
      type: ad.type,
      placement: ad.placement,
      title: ad.title ?? "",
      mediaUrl: ad.media_url ?? "",
      targetUrl: ad.target_url ?? "",
      startDate: toLocalInput(ad.start_date),
      endDate: toLocalInput(ad.end_date),
      isActive: ad.is_active,
    });
    setError(null);
    setNotice(null);
    setProgress(0);
  }, []);

  function patch(changes: Partial<FormState>) {
    setForm((current) => (current ? { ...current, ...changes } : current));
  }

  async function uploadFile(file: File) {
    if (!form) return;
    const isVideo = form.type === "video";
    const allowed = isVideo ? VIDEO_TYPES : IMAGE_TYPES;
    const limit = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (!allowed.includes(file.type)) {
      setError(isVideo ? "صيغة الفيديو غير مدعومة (MP4 أو WebM أو MOV)" : "صيغة الصورة غير مدعومة (PNG أو JPG أو WebP أو GIF)");
      return;
    }
    if (file.size > limit) {
      setError(isVideo ? "حجم الفيديو أكبر من 50 ميجابايت" : "حجم الصورة أكبر من 8 ميجابايت");
      return;
    }

    setError(null);
    setUploading(true);
    setProgress(0);
    try {
      const resourceType = isVideo ? "video" : "image";
      const signatureResponse = await fetch("/api/ads/signature", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ resourceType }),
        cache: "no-store",
      });
      const signature = (await signatureResponse.json().catch(() => null)) as
        | { cloudName?: string; apiKey?: string; timestamp?: number; folder?: string; signature?: string; error?: string }
        | null;
      if (!signatureResponse.ok || !signature?.cloudName || !signature.signature || !signature.apiKey) {
        throw new Error(signature?.error ?? "تعذر تجهيز الرفع");
      }

      const body = new FormData();
      body.set("file", file);
      body.set("api_key", signature.apiKey);
      body.set("timestamp", String(signature.timestamp ?? ""));
      body.set("folder", signature.folder ?? "");
      body.set("signature", signature.signature);

      const result = await new Promise<{ secure_url?: string; error?: { message?: string } }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `https://api.cloudinary.com/v1_1/${signature.cloudName}/${resourceType}/upload`);
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
        };
        xhr.onload = () => {
          try {
            resolve(JSON.parse(xhr.responseText) as { secure_url?: string; error?: { message?: string } });
          } catch {
            reject(new Error("رد غير صالح من Cloudinary"));
          }
        };
        xhr.onerror = () => reject(new Error("تعذر الاتصال بـ Cloudinary"));
        xhr.send(body);
      });

      if (!result.secure_url) throw new Error(result.error?.message ?? "تعذر رفع الملف");
      patch({ mediaUrl: result.secure_url });
      setProgress(100);
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "تعذر رفع الملف");
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (!form) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        title: form.title,
        type: form.type,
        placement: form.placement,
        mediaUrl: form.type === "adsense" ? null : form.mediaUrl,
        targetUrl: form.targetUrl,
        startDate: form.startDate ? new Date(form.startDate).toISOString() : null,
        endDate: form.endDate ? new Date(form.endDate).toISOString() : null,
        isActive: form.isActive,
      };
      const response = await fetch(form.id ? `/api/ads/${form.id}` : "/api/ads", {
        method: form.id ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        cache: "no-store",
      });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? "تعذر حفظ الإعلان");
      setForm(null);
      setNotice(form.id ? "تم تحديث الإعلان" : "تم إنشاء الإعلان");
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "تعذر حفظ الإعلان");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(ad: AdRow) {
    setBusyId(ad.id);
    setError(null);
    try {
      const response = await fetch(`/api/ads/${ad.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isActive: !ad.is_active }),
        cache: "no-store",
      });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? "تعذر تغيير حالة الإعلان");
      setNotice(ad.is_active ? "تم إيقاف الإعلان" : "تم تشغيل الإعلان");
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "تعذر تغيير حالة الإعلان");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(ad: AdRow) {
    if (!window.confirm(`حذف الإعلان "${ad.title ?? TYPE_LABELS[ad.type]}"؟ الخطوة دي مش بترجع.`)) return;
    setBusyId(ad.id);
    setError(null);
    try {
      const response = await fetch(`/api/ads/${ad.id}`, { method: "DELETE", cache: "no-store" });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? "تعذر حذف الإعلان");
      setNotice("تم حذف الإعلان");
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "تعذر حذف الإعلان");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {ads.length > 0 ? `${ads.length} إعلان` : "مفيش إعلانات لسه"}
        </p>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="h-11 w-full rounded-xl bg-red-700 px-5 text-sm font-bold text-white transition hover:bg-red-800 sm:w-auto"
          >
            إعلان جديد
          </button>
        )}
      </div>

      {notice && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-800">
          {error}
        </p>
      )}

      {form && (
        <section className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-xl sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">{form.id ? "تعديل الإعلان" : "إعلان جديد"}</h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700">
              نوع الإعلان
              <select
                value={form.type}
                onChange={(event) => patch({ type: event.target.value as AdType, mediaUrl: "" })}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none focus:border-red-600"
              >
                <option value="image">صورة</option>
                <option value="video">فيديو</option>
                <option value="adsense">جوجل أدسنس (كود بيتولّد من الإعدادات)</option>
              </select>
            </label>

            <label className="block text-sm font-bold text-slate-700">
              مكان الظهور
              <select
                value={form.placement}
                onChange={(event) => patch({ placement: event.target.value as AdPlacement })}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none focus:border-red-600"
              >
                {Object.entries(PLACEMENT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <span className="mt-1 block text-xs font-normal text-slate-500">{RECOMMENDED[form.placement]}</span>
            </label>

            <label className="block text-sm font-bold text-slate-700 sm:col-span-2">
              عنوان الإعلان (اختياري — للتوضيح في اللوحة وللـ alt)
              <input
                value={form.title}
                onChange={(event) => patch({ title: event.target.value })}
                maxLength={140}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal outline-none focus:border-red-600"
                placeholder="مثال: عرض الصيف على الموبايلات"
              />
            </label>

            {form.type !== "adsense" && (
              <div className="sm:col-span-2">
                <span className="block text-sm font-bold text-slate-700">
                  {form.type === "video" ? "ملف الفيديو (حتى 50 ميجابايت)" : "ملف الصورة (حتى 8 ميجابايت)"}
                </span>
                <div className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <input
                    type="file"
                    accept={form.type === "video" ? "video/mp4,video/webm,video/quicktime" : "image/png,image/jpeg,image/webp,image/gif"}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void uploadFile(file);
                      event.target.value = "";
                    }}
                    className="block w-full text-sm font-normal text-slate-600"
                  />
                  {form.mediaUrl && (
                    <span className="flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                      {form.type === "video" ? (
                        <span className="text-xs font-bold text-slate-500">فيديو ✓</span>
                      ) : (
                        <Image src={form.mediaUrl} alt="معاينة" width={96} height={56} unoptimized className="h-full w-full object-cover" />
                      )}
                    </span>
                  )}
                </div>
                {uploading && (
                  <div className="mt-2">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div className="h-full rounded-full bg-red-700 transition-all" style={{ width: `${progress}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">جاري الرفع… {progress}%</p>
                  </div>
                )}
                {form.mediaUrl && <p dir="ltr" className="mt-2 truncate text-xs text-slate-400">{form.mediaUrl}</p>}
              </div>
            )}

            <label className="block text-sm font-bold text-slate-700 sm:col-span-2">
              رابط الهدف (بيتفتح في تاب جديد)
              <input
                value={form.targetUrl}
                onChange={(event) => patch({ targetUrl: event.target.value })}
                dir="ltr"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal outline-none focus:border-red-600"
                placeholder="https://example.com/offer"
              />
            </label>

            <label className="block text-sm font-bold text-slate-700">
              يبدأ من (اختياري)
              <input
                type="datetime-local"
                value={form.startDate}
                onChange={(event) => patch({ startDate: event.target.value })}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal outline-none focus:border-red-600"
              />
            </label>

            <label className="block text-sm font-bold text-slate-700">
              ينتهي في (اختياري — بيختفي تلقائياً)
              <input
                type="datetime-local"
                value={form.endDate}
                onChange={(event) => patch({ endDate: event.target.value })}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal outline-none focus:border-red-600"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3 sm:col-span-2">
              <span className="text-sm font-bold text-slate-700">مفعّل</span>
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => patch({ isActive: event.target.checked })}
                className="h-5 w-5 accent-red-700"
              />
            </label>
          </div>

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => void submit()}
              disabled={saving || uploading}
              className="h-11 w-full rounded-xl bg-red-700 px-5 text-sm font-bold text-white transition hover:bg-red-800 disabled:opacity-60 sm:w-auto"
            >
              {saving ? "جاري الحفظ…" : form.id ? "حفظ التعديلات" : "إنشاء الإعلان"}
            </button>
            <button
              type="button"
              onClick={() => { setForm(null); setError(null); }}
              className="h-11 w-full rounded-xl border border-slate-300 px-5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 sm:w-auto"
            >
              إلغاء
            </button>
          </div>
        </section>
      )}

      {ads.length === 0 && !form && (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-4 py-10 text-center text-sm text-slate-500">
          مفيش إعلانات لسه. اضغط «إعلان جديد» واختار المكان والنوع.
        </p>
      )}

      <div className="grid gap-3">
        {ads.map((ad) => {
          const state = adStatus(ad);
          return (
            <article key={ad.id} className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-xl">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <span className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  {ad.type === "image" && ad.media_url ? (
                    <Image src={ad.media_url} alt={ad.title ?? "إعلان"} width={96} height={64} unoptimized className="h-full w-full object-cover" />
                  ) : (
                    <span className="px-1 text-center text-[11px] font-bold text-slate-500">
                      {ad.type === "video" ? "فيديو" : ad.type === "adsense" ? "أدسنس" : "—"}
                    </span>
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-bold text-slate-900">{ad.title ?? "بدون عنوان"}</h3>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">{TYPE_LABELS[ad.type]}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${state.tone}`}>{state.label}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{PLACEMENT_LABELS[ad.placement]}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    من {formatDate(ad.start_date)} — إلى {formatDate(ad.end_date)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>مشاهدات: <b className="text-slate-900">{ad.views.toLocaleString("ar-EG")}</b></span>
                    <span>نقرات: <b className="text-slate-900">{ad.clicks.toLocaleString("ar-EG")}</b></span>
                    <span>CTR: <b className="text-slate-900">{ctr(ad)}</b></span>
                  </div>
                </div>

                {canManage && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(ad)}
                      className="h-9 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                    >
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleActive(ad)}
                      disabled={busyId === ad.id}
                      className="h-9 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      {ad.is_active ? "إيقاف" : "تشغيل"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(ad)}
                      disabled={busyId === ad.id}
                      className="h-9 rounded-lg border border-rose-200 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                    >
                      حذف
                    </button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
