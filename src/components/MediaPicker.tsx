"use client";

import Image from "next/image";
import { useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";

export interface PickableMedia {
  id: string;
  url: string;
  resource_type: "image" | "video";
  alt_text: string | null;
  format: string | null;
}

export function MediaPicker({ onSelect, resourceType }: { onSelect: (media: PickableMedia) => void; resourceType?: "image" | "video" }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [media, setMedia] = useState<PickableMedia[]>([]);
  const [error, setError] = useState("");

  async function showPicker() {
    setOpen(true);
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/media/library", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر تحميل مكتبة الوسائط.");
      setMedia((result.media ?? []).filter((item: PickableMedia) => !resourceType || item.resource_type === resourceType));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر تحميل مكتبة الوسائط.");
    } finally {
      setLoading(false);
    }
  }

  return <>
    <button type="button" onClick={() => void showPicker()} className="btn btn-glass h-9 min-h-9 px-3"><ImagePlus size={15} />اختيار من المكتبة</button>
    {open && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="media-picker-title" className="flex max-h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3"><h2 id="media-picker-title" className="font-bold text-slate-900">اختيار وسيط من المكتبة</h2><button type="button" title="إغلاق" aria-label="إغلاق" onClick={() => setOpen(false)} className="btn btn-glass h-9 min-h-9 px-2"><X size={17} /></button></header>
        {error && <p role="alert" className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {loading ? <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="animate-spin" size={18} />جارٍ تحميل الوسائط…</div> : <div className="grid flex-1 auto-rows-max grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-3 lg:grid-cols-4">
          {media.map((item) => <button key={item.id} type="button" onClick={() => { onSelect(item); setOpen(false); }} className="overflow-hidden rounded-lg border border-slate-200 text-right hover:border-red-400 focus-visible:outline-red-700">
            <div className="relative aspect-[4/3] bg-slate-100">{item.resource_type === "video" ? <video src={item.url} preload="metadata" className="h-full w-full object-contain" /> : <Image src={item.url} alt={item.alt_text ?? "وسيط من المكتبة"} fill unoptimized sizes="25vw" className="object-cover" />}</div>
            <span className="block truncate px-2 py-2 text-xs text-slate-700">{item.alt_text || item.format || item.resource_type}</span>
          </button>)}
          {!media.length && !error && <p className="col-span-full py-12 text-center text-sm text-slate-500">لا توجد وسائط متاحة للاختيار.</p>}
        </div>}
      </section>
    </div>}
  </>;
}