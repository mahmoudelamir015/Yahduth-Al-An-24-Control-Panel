"use client";

import { useEffect, useState } from "react";
import { Loader2, Pencil, Trash2, RotateCcw } from "lucide-react";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  deleted_at: string | null;
}

export default function CategoriesPage() {
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [deleted, setDeleted] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [isActive, setIsActive] = useState(true);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [active, trash] = await Promise.all([
        fetch("/api/categories", { cache: "no-store" }),
        fetch("/api/categories/deleted", { cache: "no-store" }),
      ]);
      const activeBody = await active.json();
      const trashBody = await trash.json();
      if (!active.ok) throw new Error(activeBody.error || "تعذر تحميل الأقسام");
      setRows(activeBody.categories ?? []);
      setDeleted(trash.ok ? trashBody.categories ?? [] : []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تحميل الأقسام");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function startEdit(row: CategoryRow) {
    setEditing(row);
    setName(row.name);
    setSlug(row.slug);
    setDescription(row.description ?? "");
    setSortOrder(row.sort_order);
    setIsActive(row.is_active);
  }

  function resetForm() {
    setEditing(null);
    setName("");
    setSlug("");
    setDescription("");
    setSortOrder(0);
    setIsActive(true);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy("save");
    setError(null);
    try {
      const response = await fetch(editing ? `/api/categories/${editing.id}` : "/api/categories", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, slug, description, sortOrder, isActive }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || `تعذر حفظ القسم (${response.status})`);
      resetForm();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر حفظ القسم");
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    setBusy(id);
    setError(null);
    try {
      const response = await fetch(`/api/categories/${id}`, { method: "DELETE" });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || `تعذر حذف القسم (${response.status})`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر حذف القسم");
    } finally {
      setBusy(null);
    }
  }

  async function restore(id: string) {
    setBusy(id);
    setError(null);
    try {
      const response = await fetch(`/api/categories/${id}/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: true }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || `تعذر استرجاع القسم (${response.status})`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر استرجاع القسم");
    } finally {
      setBusy(null);
    }
  }

  async function toggleActive(row: CategoryRow) {
    setBusy(row.id);
    setError(null);
    try {
      const response = await fetch(`/api/categories/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !row.is_active }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || `تعذر تغيير حالة القسم (${response.status})`);
      // تحديث متفائل: الواجهة تتغير فوراً بدل ما ننتظر إعادة تحميل القائمة.
      setRows((current) => current.map((item) => (item.id === row.id ? { ...item, is_active: !item.is_active } : item)));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تغيير حالة القسم");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-5">
      <AdminBreadcrumbs />
      <div>
        <h1 className="text-2xl font-bold text-slate-900">الأقسام</h1>
        <p className="mt-1 text-sm text-slate-500">إدارة أقسام الموقع والأرشيف المرتبط بها.</p>
      </div>
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            {loading ? <div className="p-10 text-center"><Loader2 className="mx-auto animate-spin" /></div> : (
              <table className="w-full min-w-[620px] text-right text-sm">
                <thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">القسم</th><th className="px-4 py-3">الرابط</th><th className="px-4 py-3">الترتيب</th><th className="px-4 py-3">الحالة</th><th className="px-4 py-3">إجراء</th></tr></thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-bold text-slate-900">{row.name}</td>
                      <td className="px-4 py-3 text-slate-500" dir="ltr">{row.slug}</td>
                      <td className="px-4 py-3">{row.sort_order}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={row.is_active}
                          aria-label={`${row.is_active ? "إيقاف" : "تشغيل"} قسم ${row.name}`}
                          onClick={() => void toggleActive(row)}
                          disabled={busy !== null}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${row.is_active ? "bg-emerald-500" : "bg-slate-300"}`}
                        >
                          {/* RTL: المقبض بيبدأ من اليمين وبيتحرك للشمال لما القسم يتفعّل */}
                          <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${row.is_active ? "-translate-x-7" : "translate-x-0"}`} />
                        </button>
                        <span className="ms-2 text-xs text-slate-500">{row.is_active ? "نشط" : "غير نشط"}</span>
                      </td>
                      <td className="px-4 py-3"><div className="flex gap-3"><button type="button" onClick={() => startEdit(row)} className="flex items-center gap-1 text-red-700"><Pencil size={15} />تعديل</button><button type="button" onClick={() => void remove(row.id)} disabled={busy !== null} className="flex items-center gap-1 text-slate-600"><Trash2 size={15} />حذف</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {deleted.length > 0 && <div className="overflow-x-auto rounded-xl border border-amber-200 bg-white"><h2 className="px-4 pt-4 font-bold">أقسام محذوفة</h2><table className="mt-2 w-full min-w-[620px] text-right text-sm"><tbody>{deleted.map((row) => <tr key={row.id} className="border-t"><td className="px-4 py-3 font-bold">{row.name}</td><td className="px-4 py-3"><button type="button" onClick={() => void restore(row.id)} className="flex items-center gap-1 text-emerald-700"><RotateCcw size={15} />استرجاع</button></td></tr>)}</tbody></table></div>}
        </div>
        <form onSubmit={save} className="h-fit space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-bold">{editing ? "تعديل القسم" : "قسم جديد"}</h2>
          <label className="block text-xs font-bold text-slate-600">الاسم<input value={name} onChange={(event) => setName(event.target.value)} required className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></label>
          <label className="block text-xs font-bold text-slate-600">الرابط<input value={slug} onChange={(event) => setSlug(event.target.value)} required dir="ltr" className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></label>
          <label className="block text-xs font-bold text-slate-600">الوصف<textarea value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label>
          <label className="block text-xs font-bold text-slate-600">الترتيب<input type="number" value={sortOrder} onChange={(event) => setSortOrder(Number(event.target.value))} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />نشط</label>
          <div className="flex gap-2"><button type="submit" disabled={busy !== null} className="h-10 flex-1 rounded-lg bg-red-700 font-bold text-white">{busy === "save" ? "جارٍ الحفظ…" : "حفظ"}</button>{editing && <button type="button" onClick={resetForm} className="h-10 rounded-lg border px-3 font-bold">إلغاء</button>}</div>
        </form>
      </div>
    </section>
  );
}
