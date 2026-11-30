"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ImagePlus, Trash2, Eye } from "lucide-react";
import { ArticleEditor, type UploadedMedia } from "@/components/ArticleEditor";

export interface ArticleFormCategory {
  id: string;
  name: string;
}

export interface ArticleFormValues {
  id?: string;
  title: string;
  slug: string;
  categoryId: string;
  status: string;
  isBreaking: boolean;
  breakingExpiresAt: string;
  scheduledAt: string;
  coverImageUrl: string;
  coverImageAlt: string;
  content: unknown;
}

interface Props {
  mode: "create" | "edit";
  categories: ArticleFormCategory[];
  initial: ArticleFormValues;
  canPublish: boolean;
  canUpload: boolean;
  canEditContent: boolean;
}

const inputClass = "h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-red-600 disabled:bg-slate-100";
const labelClass = "mb-1.5 block text-xs font-bold text-slate-600";

/** المحرر ممكن يبعت undefined قبل ما يبدأ؛ ده الشكل الافتراضي للمستند الفاضي. */
function normalizeContent(value: unknown): unknown {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  return { type: "doc", content: [{ type: "paragraph" }] };
}

/** تحويل local datetime → ISO (بدون منطقة زمنية مضللة). */
function toIso(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

/** ISO → قيمة datetime-local بالتوقيت المحلي (للعرض في الحقل). */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ArticleForm({ mode, categories, initial, canPublish, canUpload, canEditContent }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [categoryId, setCategoryId] = useState(initial.categoryId || categories[0]?.id || "");
  const [status, setStatus] = useState(initial.status);
  const [isBreaking, setIsBreaking] = useState(initial.isBreaking);
  const [breakingExpiresAt, setBreakingExpiresAt] = useState(toLocalInput(initial.breakingExpiresAt));
  const [scheduledAt, setScheduledAt] = useState(toLocalInput(initial.scheduledAt));
  const [coverImageUrl, setCoverImageUrl] = useState(initial.coverImageUrl);
  const [coverImageAlt, setCoverImageAlt] = useState(initial.coverImageAlt);
  const [excerpt, setExcerpt] = useState("");
  /**
   * محتوى المحرر. دالة init عشان تتحسب مرة واحدة: سرّج التهيئة المستننية وهمية
   * كانت بتتحولا لـ undefined، و JSON.stringify(undefined) بيرجع undefined →
   * الـ FormData بيبعت الحقل فاضي والـ API بيرد "المقال فاضي".
   */
  const [content, setContent] = useState<unknown>(() => normalizeContent(initial.content));
  // بندم ARTICLE EDITOR مباشرة بالمحتوى الجاي من السيرفر؛ setContent بلا onUpdate
  // كان بيسبب إعادة تهيئة للمحرر وتضييع اللي المستخدم كتبه بعد فتح الصفحة.
  const [serverContent] = useState<unknown>(() => normalizeContent(initial.content));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [mediaCount, setMediaCount] = useState(0);
  /** وسائط اترفعت قبل أول إنشاء للمقال — بتتربط بعد الحفظ. */
  const pendingMediaRef = useRef<string[]>([]);
  const [articleId] = useState(initial.id);
  const coverRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const autoSlug = useMemo(() => {
    if (slugTouched) return slug;
    // العنوان العربي بدون حروف لاتينية → نولّد slug مؤقت فريد.
    const latin = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70);
    if (latin) return latin;
    return title.trim() ? `article-${Date.now().toString(36)}` : "";
  }, [title, slug, slugTouched]);

  async function uploadCover(file: File) {
    setCoverBusy(true);
    setError(null);
    try {
      const signResponse = await fetch("/api/cloudinary/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resourceType: "image" }),
      });
      const sign = await signResponse.json();
      if (!signResponse.ok) throw new Error(sign.error || "تعذر توقيع الرفع");

      const form = new FormData();
      form.append("file", file);
      form.append("api_key", sign.apiKey);
      form.append("timestamp", String(sign.timestamp));
      form.append("folder", sign.folder);
      form.append("signature", sign.signature);
      const response = await fetch(sign.uploadUrl, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error?.message || "تعذر رفع الصورة");

      const registered = await fetch("/api/media/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: result.secure_url,
          publicId: result.public_id,
          resourceType: "image",
          format: result.format,
          width: result.width,
          height: result.height,
          sizeBytes: result.bytes,
          altText: file.name,
          articleId,
        }),
      });
      const registeredBody = await registered.json().catch(() => null);
      if (registered.ok && !articleId && registeredBody?.media?.id) {
        pendingMediaRef.current.push(registeredBody.media.id as string);
      }
      setCoverImageUrl(result.secure_url);
      setCoverImageAlt(file.name);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "تعذر رفع الصورة");
    } finally {
      setCoverBusy(false);
      if (coverRef.current) coverRef.current.value = "";
    }
  }

  async function submit(event: { preventDefault: () => void }) {
    event.preventDefault();
    setError(null);

    // الـ FormData بتتبني يدوياً من الـ state. الحقول ليها name="" كمان عشان
    // أدوات الـ QA/E2E تقدر تلاقيها بسهولة (المصدر يفضل الـ state مش الـ DOM).

    const plain = JSON.stringify(content);
    const isEmpty = !plain || plain.length < 60;
    if (!title.trim()) return setError("العنوان مطلوب");
    if (!categoryId) return setError("اختر القسم");
    if (mode === "create" && isEmpty) return setError("المقال فاضي — اكتب المحتوى الأول");
    if (status === "published" && !canPublish) return setError("ليس لديك صلاحية النشر");
    if (isBreaking && !canPublish) return setError("ليس لديك صلاحية تعيين خبر عاجل");
    if (status === "scheduled" && !scheduledAt) return setError("حدد وقت النشر للمقال المجدول");

    setSaving(true);
    // المحرر ممكن يبعت undefined قبل ما يبدأ التحرير؛ بنطبّع الشكل وبعدها بنتأكد إن في نص فعلي.
    const contentJson = JSON.stringify(normalizeContent(content));
    const formData = new FormData();
    formData.set("title", title.trim());
    formData.set("slug", autoSlug);
    formData.set("categoryId", categoryId);
    formData.set("status", status);
    if (isBreaking) formData.set("isBreaking", "on");
    formData.set("breakingExpiresAt", toIso(breakingExpiresAt));
    formData.set("scheduledAt", toIso(scheduledAt));
    formData.set("coverImageUrl", coverImageUrl);
    formData.set("coverImageAlt", coverImageAlt);
    formData.set("excerpt", excerpt.trim());
    formData.set("content", contentJson);
    if (pendingMediaRef.current.length > 0) {
      formData.set("pendingMedia", JSON.stringify(pendingMediaRef.current));
    }

    const action = mode === "create" ? "/api/articles/create" : `/api/articles/${initial.id}/update`;
    try {
      const response = await fetch(action, {
        method: "POST",
        body: formData,
        headers: { Accept: "application/json" },
      });
      // نجاح الحفظ = تحويل (redirect) لصفحة التعديل؛ غلطة = JSON فيه error.
      // ملاحظة: window.location.assign كان بيتلغي أحياناً، وrouter.push + router.refresh
      // على نفس الهدف كانوا بيلغوا بعض. بننتقل بس، ولو نفس الصفحة بنعمل refresh.
      const location = response.headers.get("location");
      if (response.ok && location) {
        const target = new URL(location, window.location.origin);
        if (target.pathname.startsWith("/articles/edit/")) {
          const next = target.pathname + target.search;
          if (next === window.location.pathname + window.location.search) router.refresh();
          else router.push(next);
          return;
        }
      }
      const payload = await response.json().catch(() => null);
      setError(payload?.error ?? "تعذر حفظ المقال");
    } catch {
      setError("تعذر الاتصال بالسيرفر");
    } finally {
      setSaving(false);
    }
  }

  const disabled = !canEditContent;

  return (
    <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <input
            name="title"
            aria-label="عنوان المقال"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="عنوان المقال…"
            disabled={disabled}
            className="h-14 w-full rounded-lg border border-transparent px-2 text-2xl font-extrabold text-slate-900 outline-none placeholder:text-slate-300 focus:border-slate-200"
          />
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500" dir="ltr">
            <span className="shrink-0">/article/</span>
            <input
              name="slug"
              aria-label="الرابط المختصر"
              value={autoSlug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(event.target.value);
              }}
              placeholder="slug"
              disabled={disabled}
              className="h-8 flex-1 rounded-md border border-slate-200 px-2 text-xs outline-none focus:border-red-600"
            />
            {autoSlug && (
              <a href={`${(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "")}/article/${autoSlug}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-slate-500 hover:text-red-700">
                <Eye size={13} /> معاينة
              </a>
            )}
          </div>
        </div>

        <ArticleEditor
          initialContent={serverContent}
          onChange={setContent}
          articleId={articleId}
          canUpload={canUpload}
          onMediaUploaded={(media: UploadedMedia & { mediaId?: string }) => {
            setMediaCount((count) => count + 1);
            // قبل أول حفظ: نخزن الـ id ونربطه لما المقال يتعمل.
            if (!articleId && media.mediaId) pendingMediaRef.current.push(media.mediaId);
          }}
          onUploadError={setError}
        />

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <label htmlFor="excerpt" className={labelClass}>المقتطف (اختياري — لو سابه فاضي يتولد من المحتوى)</label>
          <textarea
            id="excerpt"
            name="excerpt"
            value={excerpt}
            onChange={(event) => setExcerpt(event.target.value)}
            rows={3}
            disabled={disabled}
            className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-red-600"
          />
        </div>
      </div>

      <aside className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-bold text-slate-900">إعدادات المقال</h2>

          <label htmlFor="categoryId" className={labelClass}>القسم</label>
          <select id="categoryId" name="categoryId" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} disabled={disabled || !canEditContent} className={inputClass}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>

          <label htmlFor="status" className={`${labelClass} mt-3`}>الحالة</label>
          <select id="status" name="status" value={status} onChange={(event) => setStatus(event.target.value)} className={inputClass}>
            <option value="draft">مسودة</option>
            <option value="review">مراجعة</option>
            <option value="scheduled">مجدول</option>
            {canPublish && <option value="published">منشور</option>}
            {canPublish && <option value="archived">مؤرشف</option>}
          </select>
          {!canPublish && <p className="mt-1 text-[11px] text-amber-600">النشر يحتاج صلاحية articles.publish.</p>}

          {status === "scheduled" && (
            <>
              <label htmlFor="scheduledAt" className={`${labelClass} mt-3`}>وقت النشر المجدول</label>
              <input id="scheduledAt" name="scheduledAt" type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} className={inputClass} />
            </>
          )}

          <div className="mt-4 rounded-lg border border-slate-200 p-3">
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-800">خبر عاجل</span>
              <input
                type="checkbox"
                name="isBreaking"
                checked={isBreaking}
                onChange={(event) => setIsBreaking(event.target.checked)}
                disabled={!canPublish}
                className="h-5 w-5 accent-red-700 disabled:opacity-50"
              />
            </label>
            {isBreaking && (
              <>
                <label htmlFor="breakingExpiresAt" className={`${labelClass} mt-3`}>ينتهي العاجل في</label>
                <input id="breakingExpiresAt" name="breakingExpiresAt" type="datetime-local" value={breakingExpiresAt} onChange={(event) => setBreakingExpiresAt(event.target.value)} className={inputClass} />
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-bold text-slate-900">الصورة البارزة</h2>
          {coverImageUrl ? (
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={coverImageUrl} alt={coverImageAlt || "الصورة البارزة"} className="aspect-video w-full rounded-lg object-cover" />
              <div className="flex gap-2">
                <button type="button" onClick={() => coverRef.current?.click()} className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50">
                  استبدال
                </button>
                <button type="button" onClick={() => setCoverImageUrl("")} className="flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50">
                  <Trash2 size={13} /> حذف
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => coverRef.current?.click()}
              disabled={!canUpload || coverBusy}
              className="flex h-28 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 text-xs text-slate-500 hover:border-red-400 hover:text-red-700 disabled:opacity-50"
            >
              {coverBusy ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
              {coverBusy ? "جارٍ الرفع…" : "رفع صورة بارزة (Cloudinary)"}
            </button>
          )}
          <input
            ref={coverRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadCover(file);
            }}
          />
          {coverImageUrl && (
            <input
              name="coverImageAlt"
              aria-label="وصف الصورة"
              value={coverImageAlt}
              onChange={(event) => setCoverImageAlt(event.target.value)}
              placeholder="وصف الصورة (alt)"
              className="mt-2 h-9 w-full rounded-lg border border-slate-300 px-3 text-xs outline-none focus:border-red-600"
            />
          )}
        </div>

        <div className="sticky bottom-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</p>}
          <button type="submit" disabled={saving || disabled} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-red-700 font-bold text-white hover:bg-red-800 disabled:opacity-60">
            {saving && <Loader2 size={16} className="animate-spin" />}
            {mode === "create" ? "حفظ المقال" : "حفظ التعديلات"}
          </button>
          {mediaCount > 0 && <p className="mt-2 text-center text-[11px] text-emerald-700">تم رفع {mediaCount} وسيط وربطه بالمقال.</p>}
        </div>
      </aside>
    </form>
  );
}
