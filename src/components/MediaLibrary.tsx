"use client";

import Image from "next/image";
import { useState } from "react";
import { CheckSquare, Copy, Square, Trash2 } from "lucide-react";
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

export function MediaLibrary({ media, canDelete, canManage }: { media: MediaItem[]; canDelete: boolean; canManage: boolean }) {
  const [items, setItems] = useState(media);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [bulkAltText, setBulkAltText] = useState("");

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((current) => current.size === items.length ? new Set() : new Set(items.map((item) => item.id)));
  }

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

  async function deleteSelected() {
    if (!window.confirm(`حذف ${selected.size} ملف من مكتبة الوسائط وCloudinary؟`)) return;
    setBusy("bulk-delete");
    setMessage("");
    const results = await Promise.all([...selected].map(async (id) => {
      try {
        const response = await fetch("/api/media/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        });
        const result = await response.json();
        return { id, ok: response.ok, error: result.error as string | undefined };
      } catch {
        return { id, ok: false, error: "تعذر الاتصال بالسيرفر" };
      }
    }));
    const removed = new Set(results.filter((result) => result.ok).map((result) => result.id));
    setItems((current) => current.filter((item) => !removed.has(item.id)));
    setSelected((current) => new Set([...current].filter((id) => !removed.has(id))));
    const failed = results.filter((result) => !result.ok);
    setMessage(failed.length ? `تم حذف ${removed.size} ملف وتعذر حذف ${failed.length}. ${failed[0]?.error ?? ""}` : `تم حذف ${removed.size} ملف.`);
    if (removed.size) notifyDataChanged();
    setBusy(null);
  }

  async function updateSelectedAltText() {
    setBusy("bulk-edit");
    setMessage("");
    try {
      const response = await fetch("/api/media/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...selected], altText: bulkAltText }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر تعديل الوسائط.");
      setItems((current) => current.map((item) => selected.has(item.id) ? { ...item, alt_text: result.altText } : item));
      setMessage(`تم تعديل النص البديل لـ ${result.updated} ملف.`);
      notifyDataChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تعديل الوسائط.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-slate-600">{message}</p>
      {(canDelete || canManage) && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <button type="button" onClick={toggleAll} disabled={items.length === 0 || busy !== null} className="btn btn-glass h-9 min-h-9 px-3">
          {selected.size === items.length && items.length > 0 ? <CheckSquare size={16} /> : <Square size={16} />}
          {selected.size === items.length && items.length > 0 ? "إلغاء تحديد الكل" : "تحديد الكل"}
        </button>
        <span className="text-sm text-slate-600">{selected.size} محدد</span>
        {canManage && <>
          <input value={bulkAltText} onChange={(event) => setBulkAltText(event.target.value)} placeholder="نص بديل موحد للمحدد" aria-label="النص البديل الموحد" className="field min-w-56 flex-1" />
          <button type="button" onClick={() => void updateSelectedAltText()} disabled={!selected.size || busy !== null} className="btn btn-glass h-9 min-h-9 px-3">تعديل النص البديل</button>
        </>}
        {canDelete && <button type="button" onClick={() => void deleteSelected()} disabled={!selected.size || busy !== null} className="btn btn-danger h-9 min-h-9 px-3"><Trash2 size={15} />حذف المحدد</button>}
      </div>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {items.map((item) => <article key={item.id} className="glass overflow-hidden">
          <div className="relative aspect-[4/3] bg-slate-900/5">
            {item.resource_type === "video" ? <video src={item.url} controls preload="metadata" className="h-full w-full object-contain" /> : <Image src={item.url} alt={item.alt_text ?? "وسيط مرفوع"} fill unoptimized sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw" className="object-cover" />}
            {(canDelete || canManage) && <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggleSelected(item.id)} aria-label={`تحديد ${item.alt_text || item.format || "وسيط"}`} className="absolute right-2 top-2 z-10 h-5 w-5 accent-red-700" />}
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