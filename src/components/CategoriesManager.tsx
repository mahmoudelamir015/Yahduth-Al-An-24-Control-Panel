"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import { notifyDataChanged } from "@/components/use-auto-refresh";
import { BulkRowCheckbox } from "@/components/bulk/BulkRowCheckbox";
import { BulkSelectAll } from "@/components/bulk/BulkSelectAll";

export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  deleted_at: string | null;
}

export function CategoriesManager({ categories, deletedCategories, canCreate, canEdit, canDelete }: { categories: CategoryRow[]; deletedCategories: CategoryRow[]; canCreate: boolean; canEdit: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState(categories);
  const [deleted, setDeleted] = useState(deletedCategories);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    setRows(categories);
    setDeleted(deletedCategories);
  }, [categories, deletedCategories]);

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

  async function send(url: string, method: string, body?: unknown) {
    const response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error ?? "تعذر تحديث القسم.");
    notifyDataChanged();
    router.refresh();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("save");
    setError("");
    try {
      await send(editing ? `/api/categories/${editing.id}` : "/api/categories", editing ? "PATCH" : "POST", { name, slug, description, sortOrder, isActive });
      resetForm();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر حفظ القسم.");
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    setBusy(id);
    setError("");
    try { await send(`/api/categories/${id}`, "DELETE"); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "تعذر حذف القسم."); }
    finally { setBusy(null); }
  }

  async function restore(id: string) {
    setBusy(id);
    setError("");
    try { await send(`/api/categories/${id}/restore`, "POST", { isActive: true }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "تعذر استرجاع القسم."); }
    finally { setBusy(null); }
  }

  async function toggleActive(row: CategoryRow) {
    setBusy(row.id);
    setError("");
    setRows((current) => current.map((item) => item.id === row.id ? { ...item, is_active: !item.is_active } : item));
    try { await send(`/api/categories/${row.id}`, "PATCH", { isActive: !row.is_active }); }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر تغيير حالة القسم.");
      router.refresh();
    } finally { setBusy(null); }
  }

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className="glass overflow-x-auto">
            <table className="glass-table min-w-[620px]"><thead><tr><th className="w-10"><BulkSelectAll ids={rows.map((row) => row.id)} /></th><th>القسم</th><th>الرابط</th><th>الترتيب</th><th>الحالة</th><th>إجراء</th></tr></thead>
              <tbody>{rows.map((row) => <tr key={row.id}>
                <td><BulkRowCheckbox id={row.id} label={row.name} /></td>
                <td className="font-bold text-slate-900">{row.name}</td><td dir="ltr">{row.slug}</td><td>{row.sort_order}</td>
                <td>{canEdit ? <button type="button" role="switch" aria-checked={row.is_active} aria-label={`${row.is_active ? "إيقاف" : "تشغيل"} قسم ${row.name}`} onClick={() => void toggleActive(row)} disabled={busy !== null} className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${row.is_active ? "bg-emerald-500" : "bg-slate-300"}`}><span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${row.is_active ? "-translate-x-7" : "translate-x-0"}`} /></button> : null}<span className="ms-2 text-xs text-slate-500">{row.is_active ? "نشط" : "غير نشط"}</span></td>
                <td><div className="flex gap-3">{canEdit && <button type="button" onClick={() => startEdit(row)} className="flex items-center gap-1 text-red-700"><Pencil size={15} />تعديل</button>}{canDelete && <button type="button" onClick={() => void remove(row.id)} disabled={busy !== null} className="flex items-center gap-1 text-slate-600"><Trash2 size={15} />حذف</button>}</div></td>
              </tr>)}
              {rows.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-slate-500">لا توجد أقسام.</td></tr>}</tbody>
            </table>
          </div>
          {canDelete && deleted.length > 0 && <div className="glass overflow-x-auto"><h2 className="px-4 pt-4 font-bold">أقسام محذوفة</h2><table className="glass-table min-w-[620px]"><tbody>{deleted.map((row) => <tr key={row.id}><td className="font-bold">{row.name}</td><td><button type="button" onClick={() => void restore(row.id)} disabled={busy !== null} className="flex items-center gap-1 text-emerald-700"><RotateCcw size={15} />استرجاع</button></td></tr>)}</tbody></table></div>}
        </div>
        {(canCreate || canEdit) && <form onSubmit={save} className="glass h-fit space-y-3 p-4">
          <h2 className="font-bold">{editing ? "تعديل القسم" : "قسم جديد"}</h2>
          <label className="block text-xs font-bold text-slate-600">الاسم<input value={name} onChange={(event) => setName(event.target.value)} required className="field mt-1" /></label>
          <label className="block text-xs font-bold text-slate-600">الرابط<input value={slug} onChange={(event) => setSlug(event.target.value)} required dir="ltr" className="field mt-1" /></label>
          <label className="block text-xs font-bold text-slate-600">الوصف<textarea value={description} onChange={(event) => setDescription(event.target.value)} className="field mt-1 min-h-20" /></label>
          <label className="block text-xs font-bold text-slate-600">الترتيب<input type="number" value={sortOrder} onChange={(event) => setSortOrder(Number(event.target.value))} className="field mt-1" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />نشط</label>
          <div className="flex gap-2"><button type="submit" disabled={busy !== null || (editing ? !canEdit : !canCreate)} className="btn btn-primary flex-1">{busy === "save" ? "جارٍ الحفظ…" : "حفظ"}</button>{editing && <button type="button" onClick={resetForm} className="btn btn-glass">إلغاء</button>}</div>
        </form>}
      </div>
    </div>
  );
}