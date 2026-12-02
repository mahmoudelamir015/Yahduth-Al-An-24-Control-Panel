"use client";

import { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";

export interface EditorialMember {
  id: string;
  name: string;
  position: string;
  bio: string;
}

type Status = { kind: "idle" } | { kind: "saving" } | { kind: "ok"; message: string } | { kind: "error"; message: string };

const inputClass =
  "mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-red-400";

/** إدارة هيئة التحرير: إضافة/تعديل/حذف أعضاء وحفظهم في site_settings.editorial_board. */
export function EditorialBoardManager({ initial }: { initial: EditorialMember[] }) {
  const [members, setMembers] = useState<EditorialMember[]>(initial);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const update = (id: string, patch: Partial<EditorialMember>) => {
    setMembers((current) => current.map((member) => (member.id === id ? { ...member, ...patch } : member)));
  };

  const addMember = () => {
    setMembers((current) => [
      ...current,
      { id: `new-${Date.now().toString(36)}-${current.length}`, name: "", position: "", bio: "" },
    ]);
  };

  const removeMember = (id: string) => {
    setMembers((current) => current.filter((member) => member.id !== id));
  };

  async function save() {
    const cleaned = members.map((member) => ({
      id: member.id.startsWith("new-") ? "" : member.id,
      name: member.name.trim(),
      position: member.position.trim(),
      bio: member.bio.trim(),
    }));
    if (cleaned.some((member) => !member.name || !member.position)) {
      setStatus({ kind: "error", message: "كل عضو لازم يكون له اسم ووظيفة." });
      return;
    }
    setStatus({ kind: "saving" });
    try {
      const response = await fetch("/api/settings/editorial-board", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ members: cleaned }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string; members?: EditorialMember[] } | null;
      if (!response.ok) {
        setStatus({ kind: "error", message: payload?.error ?? "تعذر حفظ هيئة التحرير." });
        return;
      }
      if (Array.isArray(payload?.members)) setMembers(payload.members);
      setStatus({ kind: "ok", message: "تم الحفظ وظهر التعديل على الموقع." });
    } catch {
      setStatus({ kind: "error", message: "تعذر الاتصال بالسيرفر." });
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4">
        <h2 className="font-bold text-slate-900">هيئة التحرير</h2>
        <p className="mt-1 text-sm text-slate-500">
          الأسماء بتظهر في شريط أعلى الموقع العام. الترتيب هنا هو ترتيب الظهور، ولو القائمة فاضية الشريط بيختفي.
        </p>
      </div>

      <div className="space-y-3">
        {members.map((member, index) => (
          <div key={member.id} className="rounded-lg border border-slate-200 p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700">
                الاسم
                <input
                  className={inputClass}
                  value={member.name}
                  maxLength={80}
                  onChange={(event) => update(member.id, { name: event.target.value })}
                  placeholder="مثال: محمد الأمين"
                />
              </label>
              <label className="block text-sm font-bold text-slate-700">
                الوظيفة
                <input
                  className={inputClass}
                  value={member.position}
                  maxLength={80}
                  onChange={(event) => update(member.id, { position: event.target.value })}
                  placeholder="مثال: مدير مكتب المحافظات"
                />
              </label>
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <span className="text-xs text-slate-400">الترتيب: {index + 1}</span>
              <button
                type="button"
                onClick={() => removeMember(member.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-sm font-bold text-red-700 hover:bg-red-50"
              >
                <Trash2 size={15} aria-hidden /> حذف
              </button>
            </div>
          </div>
        ))}
        {members.length === 0 && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">مفيش أعضاء حالياً.</p>}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={addMember}
          disabled={members.length >= 20}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Plus size={16} aria-hidden /> إضافة عضو
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={status.kind === "saving"}
          className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
        >
          <Save size={16} aria-hidden /> {status.kind === "saving" ? "جارٍ الحفظ…" : "حفظ هيئة التحرير"}
        </button>
        {status.kind === "ok" && <span className="text-sm font-bold text-emerald-700">{status.message}</span>}
        {status.kind === "error" && <span className="text-sm font-bold text-red-700">{status.message}</span>}
      </div>
    </div>
  );
}
