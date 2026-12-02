"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CloudUpload, ImagePlus, Loader2, Trash2, Eye, Save } from "lucide-react";
import { ArticleEditor, type AutosaveSnapshot, type UploadedMedia } from "@/components/ArticleEditor";
import { MediaPicker } from "@/components/MediaPicker";
import { compressImage } from "@/lib/image-compression";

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
  imageCaption: string;
  isHeadline: boolean;
  excerpt?: string;
  content: unknown;
}

interface Props {
  mode: "create" | "edit";
  categories: ArticleFormCategory[];
  initial: ArticleFormValues;
  canPublish: boolean;
  canSchedule?: boolean;
  canArchive?: boolean;
  canFeature?: boolean;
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

/** استخراج نص مقروء من مستند Tiptap (للاستعادة المرئية في الـ prompt). */
function readableSummary(doc: unknown): string {
  function text(value: unknown): string {
    if (!value || typeof value !== "object") return "";
    const v = value as { text?: string; content?: unknown[] };
    if (typeof v.text === "string") return v.text;
    if (Array.isArray(v.content)) return v.content.map(text).join(" ");
    return "";
  }
  return text(doc).trim().slice(0, 80);
}

/**
 * حالات الزرار في الشريط السفلي. بنستخدم enum-like union عشان الـ UI يفهمها.
 * - "idle": الحالة العادية — الزرار "حفظ".
 * - "saving": جاري الإرسال (نادر، لأن الـ optimistic بيظهر success فوراً).
 * - "saved": ✅ تم الحفظ (Optimistic UI — يظهر لمدة 1.6 ثانية).
 * - "autosaved": 🔄 autosave حصل (indicator صغير في الـ footer، مش بيعمل override للزرار).
 */
type SaveState = "idle" | "saving" | "saved" | "autosaved";

export function ArticleForm({ mode, categories, initial, canPublish, canSchedule = canPublish, canArchive = canPublish, canFeature = canPublish, canUpload, canEditContent }: Props) {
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
  const [imageCaption, setImageCaption] = useState(initial.imageCaption);
  const [isHeadline, setIsHeadline] = useState(initial.isHeadline);
  const [excerpt, setExcerpt] = useState(initial.excerpt ?? "");
  const seoWarnings = [
    title.trim().length > 60 ? "العنوان أطول من 60 حرفًا." : "",
    !coverImageUrl ? "الصورة البارزة غير موجودة." : "",
    !excerpt.trim() ? "الوصف (المقتطف) غير موجود؛ أضف وصفًا قبل النشر." : "",
  ].filter(Boolean);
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
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();

  /**
   * حالة الـ Save indicator:
   * - "saved" يظهر فوراً بعد ما المستخدم يدوس حفظ (Optimistic Save)
   *   ثم يستمر 1.6s ثم يرجع لـ "idle". الـ fetch يفضل شغال في الخلفية.
   * - "autosaved" يظهر بعد كل autosave snapshot من المحرر.
   */
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const saveStateTimerRef = useRef<number | null>(null);

  const storageKey = useMemo(() => {
    return initial.id ? `editor-autosave:${initial.id}` : `editor-autosave:new:${(typeof window !== "undefined" ? window.sessionStorage.getItem("editor-session-id") : null) ?? "default"}`;
  }, [initial.id]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.sessionStorage.getItem("editor-session-id")) {
      window.sessionStorage.setItem("editor-session-id", Math.random().toString(36).slice(2, 10));
    }
  }, []);

  /**
   * استعادة من localStorage: لو لقينا نسخة أحدث من الـ initial.content (المقارنة بـ savedAt
   * مش متاحة لأن initial مش بيحفظ وقت، فنقارن بطول النص بدل ده)، بنعرض للمستخدم prompt
   * يستعيد أو يبدأ من السيرفر.
   * بنعمل ده مرة واحدة لما الـ component يثبت.
   */
  const [restoredContent, setRestoredContent] = useState<unknown | null>(null);
  const [showRestorePrompt, setShowRestorePrompt] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed) return;
      const serverText = JSON.stringify(serverContent);
      const localText = JSON.stringify(parsed);
      if (serverText === localText) return;
      setRestoredContent(parsed);
      setShowRestorePrompt(true);
    } catch {
      // localStorage تالف — نتجاهل.
    }
    // بنعمل ده مرة واحدة.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  function applyRestoredContent() {
    if (restoredContent) {
      setContent(normalizeContent(restoredContent));
    }
    setShowRestorePrompt(false);
  }
  function dismissRestoreContent() {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
    setShowRestorePrompt(false);
  }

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
      // ✅ ضغط الصورة البارزة قبل التوقيع والرفع — نفس منطق صور المحتوى.
      // الفوائد: رفع أسرع، LCP أحسن على الموقع العام، استهالك أقل لباقة Cloudinary.
      // لو الضغط فشل (صيغة غريبة) → نكمّل بالملف الأصلي من غير ما الـ upload يقع.
      const compressed = await compressImage(file);
      const signResponse = await fetch("/api/cloudinary/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resourceType: "image" }),
      });
      const sign = await signResponse.json();
      if (!signResponse.ok) throw new Error(sign.error || "تعذر توقيع الرفع");

      const form = new FormData();
      // بنرفع الملف المضغوط (WebP لو ضغطناه) عشان نبعت أصغر حجم ممكن.
      // الاسم اللي بنرفعه هو اسم الـ compressed file (ممكن يكون .webp بدل الأصلي).
      const coverFileName = compressed.name || file.name;
      form.append("file", compressed, coverFileName);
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

  /**
   * Optimistic Save + Autosave Indicator:
   * - أول ما المستخدم يدوس "حفظ"، بنعرض ✅ فوراً (Optimistic UI) بدون ما نستنى الـ fetch.
   * - الـ fetch يفضل شغال في الخلفية ويرجّع تحديث للـ URL لو نجح.
   * - لو فشل، بنرجّع الـ saveState لـ idle ونعرض الخطأ.
   * - لما ArticleEditor يبعت autosave snapshot، بنعرض indicator "مسودة محفوظة محلياً".
   */
  const performSubmit = useCallback(async (event?: { preventDefault?: () => void }) => {
    event?.preventDefault?.();
    setError(null);

    const plain = JSON.stringify(content);
    const isEmpty = !plain || plain.length < 60;
    if (!title.trim()) return setError("العنوان مطلوب");
    if (!categoryId) return setError("اختر القسم");
    if (mode === "create" && isEmpty) return setError("المقال فاضي — اكتب المحتوى الأول");
    if (status === "published" && !canPublish) return setError("ليس لديك صلاحية النشر");
    if (status === "scheduled" && !canSchedule) return setError("ليس لديك صلاحية جدولة المقالات");
    if (status === "archived" && !canArchive) return setError("ليس لديك صلاحية أرشفة المقالات");
    if ((isBreaking || isHeadline) && !canFeature) return setError("ليس لديك صلاحية تعيين عاجل أو مانشيت");
    if (status === "scheduled" && !scheduledAt) return setError("حدد وقت النشر للمقال المجدول");
    if (status === "published" && seoWarnings.length > 0 && !window.confirm(`مراجعة SEO قبل النشر:\n${seoWarnings.map((warning) => `• ${warning}`).join("\n")}\n\nهل تريد النشر على أي حال؟`)) return;

    // ✅ Optimistic Save: نظهر "تم الحفظ" فوراً قبل ما نبدأ الـ fetch.
    setSaveState("saved");
    if (saveStateTimerRef.current) window.clearTimeout(saveStateTimerRef.current);
    saveStateTimerRef.current = window.setTimeout(() => {
      setSaveState((prev) => (prev === "saved" ? "idle" : prev));
    }, 1600);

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
    formData.set("imageCaption", imageCaption.trim());
    if (isHeadline) formData.set("isHeadline", "on");
    formData.set("excerpt", excerpt.trim());
    formData.set("content", contentJson);
    if (pendingMediaRef.current.length > 0) {
      formData.set("pendingMedia", JSON.stringify(pendingMediaRef.current));
    }

    const action = mode === "create" ? "/api/articles/create" : `/api/articles/${initial.id}/update`;
    setSaving(true);
    try {
      const response = await fetch(action, {
        method: "POST",
        body: formData,
        headers: { Accept: "application/json" },
      });
      const payload = await response.json().catch(() => null);
      // fetch بيتبع الـ 303 تلقائياً، فالرد الناجح بيرجع JSON فيه redirectUrl
      // وبيكون redirected=true بدون هيدر Location. من غير الفحص ده الواجهة
      // كانت بتعرض "تعذر حفظ المقال" رغم إن المقال اتحفظ فعلاً.
      const location =
        typeof payload?.redirectUrl === "string"
          ? payload.redirectUrl
          : response.headers.get("location") ?? (response.redirected ? response.url : null);
      if (response.ok && location) {
        const target = new URL(location, window.location.origin);
        if (target.pathname.startsWith("/articles/edit/")) {
          const next = target.pathname + target.search;
          if (next === window.location.pathname + window.location.search) router.refresh();
          else router.push(next);
          return;
        }
      }
      // فشل: نرجّع الحالة ونعرض الخطأ.
      setError(payload?.error ?? "تعذر حفظ المقال");
      setSaveState("idle");
      if (saveStateTimerRef.current) window.clearTimeout(saveStateTimerRef.current);
    } catch {
      setError("تعذر الاتصال بالسيرفر");
      setSaveState("idle");
      if (saveStateTimerRef.current) window.clearTimeout(saveStateTimerRef.current);
    } finally {
      setSaving(false);
    }
  }, [
    title,
    categoryId,
    content,
    mode,
    status,
    isBreaking,
    isHeadline,
    canPublish,
    canSchedule,
    canArchive,
    canFeature,
    scheduledAt,
    autoSlug,
    breakingExpiresAt,
    coverImageUrl,
    coverImageAlt,
    imageCaption,
    excerpt,
    seoWarnings,
    initial.id,
    router,
  ]);

  const submit = performSubmit;

  /**
   * Keyboard Shortcut: Ctrl+S (من ArticleEditor).
   * ArticleEditor بيشغّل event "editor:save-request" على window. بنسمعه هنا.
   * مهم: بنستدعي submit() مباشرة (مش event form) لأن الزر submit ممكن ما يكونش
   * في الـ focus وقت الـ shortcut.
   */
  useEffect(() => {
    function onSaveRequest() {
      void performSubmit();
    }
    window.addEventListener("editor:save-request", onSaveRequest);
    return () => window.removeEventListener("editor:save-request", onSaveRequest);
  }, [performSubmit]);

  /**
   * استقبال autosave snapshots من المحرر.
   * - بنحفظ في نفس localStorage key (اللي المحرر نفسه بيستخدمه) عشان consistency.
   * - بنعرض indicator بسيط لمدة 1.4 ثانية في الفوتر.
   */
  const autosaveTimerRef = useRef<number | null>(null);
  const handleAutosave = (snapshot: AutosaveSnapshot) => {
    // snapshot بنستخدمها كـ side-effect: نطبع في الـ console في Dev عشان الـ QA يقدر يتأكد.
    if (process.env.NODE_ENV !== "production") {
      console.debug("[autosave] snapshot saved", { savedAt: snapshot.savedAt, length: JSON.stringify(snapshot.content).length });
    }
    if (saveStateTimerRef.current) window.clearTimeout(saveStateTimerRef.current);
    setSaveState("autosaved");
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      setSaveState((prev) => (prev === "autosaved" ? "idle" : prev));
    }, 1400);
  };

  const disabled = !canEditContent;
  return (
    <form ref={formRef} onSubmit={submit} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      {showRestorePrompt && restoredContent !== null && (
        <div className="lg:col-span-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-bold">تم العثور على مسودة محلية غير محفوظة:</p>
          <p className="mt-1 text-xs text-amber-800">&ldquo;{readableSummary(restoredContent) || "مسودة فارغة"}&rdquo;</p>
          {/* النسخة الاحتياطية نفسها مخزنة في الـ state، مش هنرندرها في DOM. */}
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={applyRestoredContent} className="rounded-md bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700">
              استعادة المسودة
            </button>
            <button type="button" onClick={dismissRestoreContent} className="rounded-md border border-amber-400 px-3 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100">
              تجاهل
            </button>
          </div>
        </div>
      )}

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
            if (media.mediaId && !pendingMediaRef.current.includes(media.mediaId)) pendingMediaRef.current.push(media.mediaId);
          }}
          onUploadError={setError}
          onAutosave={handleAutosave}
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
        {status === "published" && seoWarnings.length > 0 && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <h2 className="font-bold">فحص SEO قبل النشر</h2>
          <ul className="mt-2 list-inside list-disc space-y-1">{seoWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        </div>}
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
            {canSchedule && <option value="scheduled">مجدول</option>}
            {canPublish && <option value="published">منشور</option>}
            {canArchive && <option value="archived">مؤرشف</option>}
          </select>
          {!canPublish && <p className="mt-1 text-[11px] text-amber-600">النشر يحتاج صلاحية articles.publish.</p>}

          {status === "scheduled" && (
            <>
              <label htmlFor="scheduledAt" className={`${labelClass} mt-3`}>وقت النشر المجدول</label>
              <input id="scheduledAt" name="scheduledAt" type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} className={inputClass} />
            </>
          )}

          <div className="mt-4 space-y-3 rounded-lg border border-slate-200 p-3">
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-800">خبر عاجل</span>
              <input
                type="checkbox"
                name="isBreaking"
                checked={isBreaking}
                onChange={(event) => setIsBreaking(event.target.checked)}
                disabled={!canFeature}
                className="h-5 w-5 accent-red-700 disabled:opacity-50"
              />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-800">مانشيت (Hero slot أعلى الصفحة الرئيسية)</span>
              <input
                type="checkbox"
                name="isHeadline"
                checked={isHeadline}
                onChange={(event) => setIsHeadline(event.target.checked)}
                disabled={!canFeature}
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
          <div className="mb-3"><MediaPicker resourceType="image" onSelect={(media) => {
            setCoverImageUrl(media.url);
            setCoverImageAlt(media.alt_text ?? "");
            if (!pendingMediaRef.current.includes(media.id)) pendingMediaRef.current.push(media.id);
          }} /></div>
          {coverImageUrl ? (
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={coverImageUrl} alt={coverImageAlt || "الصورة البارزة"} width={800} height={450} className="aspect-video w-full rounded-lg object-cover" />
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
          {coverImageUrl && (
            <input
              name="imageCaption"
              aria-label="تعليق الصورة (caption)"
              value={imageCaption}
              onChange={(event) => setImageCaption(event.target.value)}
              placeholder="تعليق قصير يظهر تحت الصورة (اختياري)"
              className="mt-2 h-9 w-full rounded-lg border border-slate-300 px-3 text-xs outline-none focus:border-red-600"
            />
          )}
        </div>

        <div className="sticky bottom-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-bold text-red-700">{error}</p>}
          <SaveIndicator state={saveState} disabled={saving || disabled} saving={saving} mode={mode} />
          {mediaCount > 0 && <p className="mt-2 text-center text-[11px] text-emerald-700">تم رفع {mediaCount} وسيط وربطه بالمقال.</p>}
        </div>
      </aside>
    </form>
  );
}

/**
 * زرار الحفظ مع Optimistic UI + Save indicator.
 * - بنعرض "تم الحفظ" فوراً بعد الـ click (Optimistic).
 * - الزرار الحقيقي شكل تاني: فيه أيقونة + نص يتغير حسب الحالة.
 */
function SaveIndicator({ state, disabled, saving, mode }: { state: SaveState; disabled: boolean; saving: boolean; mode: "create" | "edit" }) {
  // في حالة saving الفعلي (الـ fetch شغال) → نعرض loader على الزرار.
  if (saving && state !== "saved") {
    return (
      <button type="submit" disabled className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-red-700 font-bold text-white opacity-80">
        <Loader2 size={16} className="animate-spin" /> جاري الحفظ…
      </button>
    );
  }
  // Optimistic "تم الحفظ": نعرض ✅ لمدة 1.6s.
  if (state === "saved") {
    return (
      <button type="submit" disabled className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 font-bold text-white">
        <Check size={18} /> تم الحفظ
      </button>
    );
  }
  // Autosave indicator: نعرض indicator بسيط تحت الزرار.
  const label = mode === "create" ? "حفظ المقال" : "حفظ التعديلات";
  return (
    <div className="space-y-2">
      <button type="submit" disabled={disabled} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-red-700 font-bold text-white hover:bg-red-800 disabled:opacity-60">
        <Save size={16} /> {label}
      </button>
      {state === "autosaved" && (
        <p className="flex items-center justify-center gap-1 text-[11px] text-emerald-700">
          <CloudUpload size={12} /> تم حفظ مسودة محلية
        </p>
      )}
    </div>
  );
}
