"use client";

import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import LinkExtension from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import imageCompression from "browser-image-compression";
import { Bold, Italic, Heading2, Heading3, List, ListOrdered, Quote, Link2, Undo2, Redo2, ImagePlus, Video, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface UploadedMedia {
  url: string;
  publicId: string | null;
  resourceType: "image" | "video";
}

export interface AutosaveSnapshot {
  /** المحتوى الحالي في صيغة JSON serializable. */
  content: unknown;
  /** epoch ms — لما اتاخدت اللقطة. */
  savedAt: number;
}

interface Props {
  /** الحالة الأولية للمحرر (JSON من قاعدة البيانات). */
  initialContent?: unknown;
  onChange: (content: unknown) => void;
  /** معرف المقال لربط الوسائط — اختياري قبل أول حفظ. */
  articleId?: string;
  onMediaUploaded?: (media: UploadedMedia & { mediaId?: string }) => void;
  onUploadError?: (message: string) => void;
  /**
   * autosave: كل 30 ثانية بناخد لقطة من المحتوى ونبعتها للأب بدون ما يبان للمستخدم.
   * (الأب يقدر يقرّر يحفظها كمسودة فعلاً في قاعدة البيانات أو يتجاهلها.)
   */
  onAutosave?: (snapshot: AutosaveSnapshot) => void;
  canUpload: boolean;
}

/** عقدة فيديو بسيطة: <video src controls> — والموقع بيقرأ attrs.url أو attrs.src. */
const VideoNode = Node.create({
  name: "video",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (element) => element.getAttribute("src"),
      },
      url: {
        default: null,
      },
      title: {
        default: null,
        parseHTML: (element) => element.getAttribute("title"),
      },
    };
  },
  parseHTML() {
    return [{ tag: "video[src]" }];
  },
  renderHTML({ HTMLAttributes }) {
    const src = (HTMLAttributes.src || HTMLAttributes.url) as string | null;
    return [
      "video",
      mergeAttributes(
        { controls: "true", class: "rounded-xl", src },
        { title: HTMLAttributes.title },
      ),
    ];
  },
});

/**
 * ضغط الصورة قبل رفعها لـ Cloudinary — بيقلل الحجم 50-80% بدون تأثر بصري واضح.
 * النتيجة: رفع أسرع + استهلاك أقل لباقة Cloudinary.
 *
 * - maxSizeMB: 2 MB (Cloudinary free tier بيدعم لحد 10MB، بس 2MB كفاية لمحتوى مقال).
 * - maxWidthOrHeight: 1920px (كافية لمحتوى شاشة كاملة على معظم الأجهزة).
 * - useWebWorker: true (الضغط في thread منفصل عشان الـ UI ميتجمّدش).
 * - fileType: image/webp (كل المتصفحات الحديثة بتدعمه، Cloudinary بيحوّله تلقائياً).
 */
async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  // فيديو: نتجاوز الضغط.
  if (file.type.startsWith("video/")) return file;
  try {
    const compressed = await imageCompression(file, {
      maxSizeMB: 2,
      maxWidthOrHeight: 1920,
      useWebWorker: true,
      fileType: "image/webp",
      initialQuality: 0.82,
    });
    return compressed;
  } catch (error) {
    // في حالة فشل الضغط (مثلاً صيغة غريبة) → نرجع الملف الأصلي بدون ضغط.
    console.warn("[image-compression] failed, using original:", error);
    return file;
  }
}

async function uploadToCloudinary(file: File, resourceType: "image" | "video", articleId?: string) {
  // ✅ ضغط الصورة قبل التوقيع والرفع — بيقلل الـ bandwidth وبيسرّع العملية.
  const compressed = await compressImage(file);
  const actualResourceType = compressed.type.startsWith("video/") ? "video" : resourceType;

  const signResponse = await fetch("/api/cloudinary/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resourceType: actualResourceType }),
  });
  const sign = await signResponse.json();
  if (!signResponse.ok) throw new Error(sign.error || "تعذر توقيع الرفع");

  const form = new FormData();
  // بنرفع الملف المضغوط (لو هو صورة) مع اسم وامتداد مناسب.
  const fileName = compressed.name || file.name;
  form.append("file", compressed, fileName);
  form.append("api_key", sign.apiKey);
  form.append("timestamp", String(sign.timestamp));
  form.append("folder", sign.folder);
  form.append("signature", sign.signature);

  const uploadResponse = await fetch(sign.uploadUrl, { method: "POST", body: form });
  const result = await uploadResponse.json();
  if (!uploadResponse.ok) throw new Error(result?.error?.message || "تعذر رفع الملف إلى Cloudinary");

  const registerResponse = await fetch("/api/media/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: result.secure_url,
      publicId: result.public_id,
      resourceType: result.resource_type === "video" || actualResourceType === "video" ? "video" : "image",
      format: result.format,
      width: result.width,
      height: result.height,
      duration: result.duration,
      sizeBytes: result.bytes,
      altText: fileName,
      articleId,
    }),
  });
  const registered = await registerResponse.json();
  if (!registerResponse.ok) throw new Error(registered.error || "تعذر حفظ الوسيط");

  return {
    url: result.secure_url as string,
    publicId: result.public_id as string,
    resourceType: actualResourceType,
    mediaId: registered.media?.id as string | undefined,
  };
}

function ToolbarButton({ onClick, active, disabled, label, children }: { onClick: () => void; active?: boolean; disabled?: boolean; label: string; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled} className={`${toolbarButton} ${active ? toolbarActive : ""}`}>
      {children}
    </button>
  );
}

function Toolbar({ editor, canUpload, onPick, busy }: { editor: Editor; canUpload: boolean; onPick: (type: "image" | "video") => void; busy: boolean }) {
  function setLink() {
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("رابط:", previous ?? "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 p-2">
      <ToolbarButton label="عريض (Ctrl+B)" onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")}><Bold size={17} /></ToolbarButton>
      <ToolbarButton label="مائل (Ctrl+I)" onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")}><Italic size={17} /></ToolbarButton>
      <span className="mx-1 h-6 w-px bg-slate-200" />
      <ToolbarButton label="عنوان رئيسي" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })}><Heading2 size={17} /></ToolbarButton>
      <ToolbarButton label="عنوان فرعي" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })}><Heading3 size={17} /></ToolbarButton>
      <span className="mx-1 h-6 w-px bg-slate-200" />
      <ToolbarButton label="قائمة نقطية" onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive("bulletList")}><List size={17} /></ToolbarButton>
      <ToolbarButton label="قائمة مرقمة" onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive("orderedList")}><ListOrdered size={17} /></ToolbarButton>
      <ToolbarButton label="اقتباس" onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive("blockquote")}><Quote size={17} /></ToolbarButton>
      <ToolbarButton label="رابط" onClick={setLink} active={editor.isActive("link")}><Link2 size={17} /></ToolbarButton>
      <span className="mx-1 h-6 w-px bg-slate-200" />
      <ToolbarButton label="تراجع" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}><Undo2 size={17} /></ToolbarButton>
      <ToolbarButton label="إعادة" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}><Redo2 size={17} /></ToolbarButton>
      <span className="mr-auto flex items-center gap-1">
        <ToolbarButton label="رفع صورة (تضغط تلقائياً قبل الرفع)" onClick={() => onPick("image")} disabled={!canUpload || busy}>
          {busy ? <Loader2 size={17} className="animate-spin" /> : <ImagePlus size={17} />}
        </ToolbarButton>
        <ToolbarButton label="رفع فيديو" onClick={() => onPick("video")} disabled={!canUpload || busy}>
          {busy ? <Loader2 size={17} className="animate-spin" /> : <Video size={17} />}
        </ToolbarButton>
      </span>
    </div>
  );
}

const toolbarButton = "flex h-9 w-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40";
const toolbarActive = "bg-red-50 text-red-700 hover:bg-red-50";

export function ArticleEditor({ initialContent, onChange, articleId, onMediaUploaded, onUploadError, onAutosave, canUpload }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const pickTypeRef = useRef<"image" | "video">("image");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  /** نسخة من المحتوى الحالي بنستخدمها في autosave / local backup. */
  const contentRef = useRef<unknown>(initialContent);
  /** مرجع للأب باش الـ autosave callback يقدر يوصله حتى لو تغيّر. */
  const onAutosaveRef = useRef<typeof onAutosave>(onAutosave);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: false }),
      LinkExtension.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } }),
      Image.configure({ inline: false, allowBase64: false }),
      VideoNode,
      Placeholder.configure({ placeholder: "ابدأ كتابة المقال هنا…" }),
    ],
    content: (initialContent as object) ?? {
      type: "doc",
      content: [{ type: "paragraph" }],
    },
    editorProps: { attributes: { dir: "rtl", class: "prose-editor min-h-[420px] px-5 py-4 focus:outline-none" } },
    onUpdate: ({ editor: instance }) => {
      const json = instance.getJSON();
      contentRef.current = json;
      onChange(json);
    },
  });

  useEffect(() => {
    onAutosaveRef.current = onAutosave;
  }, [onAutosave]);

  useEffect(() => {
    if (editor) setReady(true);
  }, [editor]);

  /**
   * مزامنة المحتوى الأولي. setContent(emitUpdate:false) مش بيطلق onUpdate،
   * فالمقال الجديد كان يتبعت فاضي لو المستخدم كتب قبل ما المحرر يخلص التحميل.
   * في المقابل بنعلّم الأب بالمحتوى الحالي بعد كل مزامنة (بما في ذلك إن المستخدم
   * عدّل حاجة) عشان الحالة عند الأب متبقاش undefined أبداً.
   */
  useEffect(() => {
    if (!editor) return;
    const next = initialContent ?? { type: "doc", content: [{ type: "paragraph" }] };
    const current = JSON.stringify(editor.getJSON());
    if (current !== JSON.stringify(next)) {
      editor.commands.setContent(next as object, { emitUpdate: false });
    }
    const fresh = editor.getJSON();
    contentRef.current = fresh;
    onChange(fresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, initialContent]);

  /**
   * Autosave: كل 30 ثانية بناخد لقطة من المحتوى ونبعتها للأب بدون أي مؤثر بصري.
   * الـ Key للـ localStorage مبني على articleId (لو موجود) أو hash من العنوان —
   * لو المقال لسه جديد من غير id بنولّد sessionId ثابت طول عمر الصفحة.
   */
  const sessionIdRef = useRef<string>(`new-${Math.random().toString(36).slice(2, 10)}`);
  const storageKey = articleId ? `editor-autosave:${articleId}` : `editor-autosave:new:${sessionIdRef.current}`;

  useEffect(() => {
    if (!editor) return;
    const interval = window.setInterval(() => {
      const snapshot: AutosaveSnapshot = {
        content: contentRef.current,
        savedAt: Date.now(),
      };
      onAutosaveRef.current?.(snapshot);
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [editor]);

  /**
   * Local Backup: كل 10 ثواني بنخزن المحتوى في localStorage.
   * - لو الصفحة قفلت فجأة (كراش / انقطاع نت / reload عرضي) المحتوى موجود.
   * - بنشغّل write فقط لو المحتوى فعلاً اتغيّر عن آخر مرة عشان مانكتبش بلا لزوم.
   */
  const lastLocalWriteRef = useRef<string>("");
  useEffect(() => {
    if (!editor) return;
    const interval = window.setInterval(() => {
      const json = JSON.stringify(contentRef.current);
      if (json === lastLocalWriteRef.current) return;
      try {
        window.localStorage.setItem(storageKey, json);
        lastLocalWriteRef.current = json;
      } catch (error) {
        // localStorage ممكن يكون ممتلئ أو معطّل في الـ private browsing — نتجاهل.
        console.warn("[editor-local-backup] failed:", error);
      }
    }, 10_000);
    return () => window.clearInterval(interval);
  }, [editor, storageKey]);

  /**
   * Keyboard Shortcuts:
   * - Ctrl/Cmd + S → حفظ (الأب بيستمع للحدث ده).
   * - Ctrl/Cmd + B → Bold.
   * - Ctrl/Cmd + I → Italic.
   *
   * بنستخدم capture phase عشان نسبق الـ default save behavior بتاع المتصفح
   * (اللي بيحفظ الـ HTML للصفحة) ونمنعه.
   */
  useEffect(() => {
    if (!editor) return;
    function handleKeyDown(event: KeyboardEvent) {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        event.stopPropagation();
        // بنطلق custom event — ArticleForm بيسمع عليه ويستدعي submit.
        window.dispatchEvent(new CustomEvent("editor:save-request"));
        return;
      }
      if (key === "b") {
        event.preventDefault();
        editor?.chain().focus().toggleBold().run();
        return;
      }
      if (key === "i") {
        event.preventDefault();
        editor?.chain().focus().toggleItalic().run();
      }
    }
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [editor]);

  async function handleFile(file: File) {
    const type = pickTypeRef.current;
    setBusy(true);
    try {
      const media = await uploadToCloudinary(file, type, articleId);
      onMediaUploaded?.(media);
      if (type === "image") {
        editor?.chain().focus().setImage({ src: media.url, alt: file.name }).run();
      } else {
        const node = { type: "video", attrs: { url: media.url, src: media.url, title: file.name } };
        editor?.chain().focus().insertContent(node).run();
      }
    } catch (error) {
      onUploadError?.(error instanceof Error ? error.message : "تعذر رفع الملف");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {editor && <Toolbar editor={editor} canUpload={canUpload} busy={busy} onPick={(type) => { pickTypeRef.current = type; fileRef.current?.click(); }} />}
      <input
        ref={fileRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />
      <EditorContent editor={editor} />
      <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
        {!ready
          ? "جارٍ تحميل المحرر…"
          : articleId
            ? "الوسائط المرفوعة تُربط بالمقال تلقائياً."
            : "الوسائط هتتربط بالمقال بعد أول حفظ."}
        {" "}رفع الوسائط {canUpload ? "متاح" : "غير متاح (تحتاج media.upload)"}.
        {" "}اختصارات: Ctrl+S للحفظ، Ctrl+B للعريض، Ctrl+I للمائل.
      </p>
    </div>
  );
}
