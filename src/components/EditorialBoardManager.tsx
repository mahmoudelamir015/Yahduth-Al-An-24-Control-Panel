"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2, X } from "lucide-react";

export interface EditorialMember {
  id: string;
  name: string;
  position: string;
  bio: string | null;
  avatar_url: string | null;
  display_order: number;
  is_active: boolean;
}

const emptyMember = { name: "", position: "", bio: "", avatar_url: "", display_order: 0, is_active: true };

export function EditorialBoardManager({ members }: { members: EditorialMember[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<EditorialMember | null>(null);
  const [form, setForm] = useState(emptyMember);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function startEdit(member: EditorialMember) {
    setEditing(member);
    setForm({ name: member.name, position: member.position, bio: member.bio ?? "", avatar_url: member.avatar_url ?? "", display_order: member.display_order, is_active: member.is_active });
  }

  function reset() {
    setEditing(null);
    setForm(emptyMember);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(editing ? `/api/editorial-board/${editing.id}` : "/api/editorial-board", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر حفظ العضو.");
      reset();
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر حفظ العضو.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(member: EditorialMember) {
    if (!window.confirm(`حذف ${member.name} من هيئة التحرير؟`)) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/editorial-board/${member.id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر حذف العضو.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر حذف العضو.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-3">
        {message && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{message}</p>}
        {members.map((member) => <article key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="min-w-0"><p className="font-bold text-slate-900">{member.name}</p><p className="text-sm text-slate-600">{member.position} · الترتيب {member.display_order}</p><p className="text-xs text-slate-500">{member.is_active ? "ظاهر للزوار" : "مخفي"}</p></div>
          <div className="flex gap-2"><button type="button" title="تعديل" aria-label={`تعديل ${member.name}`} onClick={() => startEdit(member)} className="btn btn-glass h-9 min-h-9 px-3"><Pencil size={15} /></button><button type="button" title="حذف" aria-label={`حذف ${member.name}`} disabled={busy} onClick={() => void remove(member)} className="btn btn-danger h-9 min-h-9 px-3"><Trash2 size={15} /></button></div>
        </article>)}
        {members.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">لا يوجد أعضاء مضافون.</p>}
      </div>
      <form onSubmit={save} className="h-fit space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between"><h2 className="font-bold">{editing ? "تعديل عضو" : "عضو جديد"}</h2>{editing && <button type="button" title="إلغاء التعديل" aria-label="إلغاء التعديل" onClick={reset} className="btn btn-glass h-8 min-h-8 px-2"><X size={15} /></button>}</div>
        <label className="block text-xs font-bold text-slate-600">الاسم<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="field mt-1" /></label>
        <label className="block text-xs font-bold text-slate-600">المنصب<input required value={form.position} onChange={(event) => setForm({ ...form, position: event.target.value })} placeholder="رئيس التحرير" className="field mt-1" /></label>
        <label className="block text-xs font-bold text-slate-600">نبذة<textarea value={form.bio} onChange={(event) => setForm({ ...form, bio: event.target.value })} className="field mt-1 min-h-20" /></label>
        <label className="block text-xs font-bold text-slate-600">رابط الصورة<input type="url" dir="ltr" value={form.avatar_url} onChange={(event) => setForm({ ...form, avatar_url: event.target.value })} className="field mt-1" /></label>
        <label className="block text-xs font-bold text-slate-600">ترتيب العرض<input type="number" value={form.display_order} onChange={(event) => setForm({ ...form, display_order: Number(event.target.value) })} className="field mt-1" /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} className="accent-red-700" />ظاهر للزوار</label>
        <button type="submit" disabled={busy} className="btn btn-primary w-full"><Plus size={16} />{busy ? "جارٍ الحفظ…" : editing ? "حفظ التعديلات" : "إضافة عضو"}</button>
      </form>
    </div>
  );
}