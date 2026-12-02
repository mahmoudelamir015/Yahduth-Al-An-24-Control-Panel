"use client";

import Image from "next/image";
import { useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { notifyDataChanged } from "@/components/use-auto-refresh";

interface MediaItem {
  id: string;
  url: string;
  public_id: string | null;
  resource_type: "image" | "video";
  format: string | null;
  width: number | null;
  height: number | null;
  duration: number | null;
  size_bytes: number | null;
  alt_text: string | null;
  created_at: string;
}

export function MediaLibrary({ media, canDelete }: { media: MediaItem[]; canDelete: boolean }) {
  const [items, setItems] = useState(media);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("تم نسخ الرابط.");
    } catch {
      setMessage("تعذر نسخ الرابط من المتصفح.");
    }
  }

  async function deleteItem(item: MediaItem) {
    if (!window.confirm("حذف الملف من مكتبة الوسائط وCloudinary؟")) return;
    setBusy(item.id);
    setMessage("");
    try {
      const response = await fetch("/api/media/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر حذف الملف.");
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      notifyDataChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر حذف الملف.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-slate-600">{message}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {items.map((item) => <article key={item.id} className="glass overflow-hidden">
          <div className="relative aspect-[4/3] bg-slate-900/5">
            {item.resource_type === "video" ? <video src={item.url} controls preload="metadata" className="h-full w-full object-contain" /> : <Image src={item.url} alt={item.alt_text ?? "وسيط مرفوع"} fill unoptimized sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw" className="object-cover" />}
          </div>
          <div className="space-y-2 p-3">
            <p className="truncate text-xs text-slate-600" title={item.alt_text ?? item.url}>{item.alt_text || item.format || item.resource_type}</p>
            <div className="flex gap-2">
              <button type="button" title="نسخ الرابط" aria-label="نسخ الرابط" onClick={() => void copyUrl(item.url)} className="btn btn-glass h-9 min-h-9 flex-1 px-2"><Copy size={15} />نسخ</button>
              {canDelete && <button type="button" title="حذف الوسيط" aria-label="حذف الوسيط" disabled={busy !== null} onClick={() => void deleteItem(item)} className="btn btn-danger h-9 min-h-9 px-2"><Trash2 size={15} />{busy === item.id ? "..." : "حذف"}</button>}
            </div>
          </div>
        </article>)}
      </div>
      {items.length === 0 && <p className="glass p-10 text-center text-sm text-slate-500">مكتبة الوسائط فارغة.</p>}
    </div>
  );
}