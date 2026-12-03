"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * إعدادات جوجل أدسنس (المدير العام فقط).
 *
 * بيتحفظ Publisher ID بالشكل ca-pub- + 16 رقم، والموقع بيولّد كود أدسنس بنفسه
 * من المعرّف ده — مفيش أي HTML بيتكتب هنا. الفحص النهائي على السيرفر.
 */
export function AdsenseSettingsForm({
  publisherId,
  enabled,
  ready,
}: {
  publisherId: string;
  enabled: boolean;
  ready: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(publisherId);
  const [active, setActive] = useState(enabled);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/settings/adsense", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ publisherId: value.trim(), enabled: active }),
        cache: "no-store",
      });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? "تعذر حفظ الإعدادات");
      setNotice("تم حفظ إعدادات أدسنس");
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "تعذر حفظ الإعدادات");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-xl sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-slate-900">جوجل أدسنس</h2>
          <p className="mt-1 text-sm text-slate-500">
            الكود بيتولّد تلقائياً من معرّف الناشر — مفيش حاجة تكتب كود HTML. الإعلانات الصورية والفيديو بتتدار من صفحة الإعلانات.
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${active && value.trim() ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
          {active && value.trim() ? "مفعّل" : "مقفول"}
        </span>
      </div>

      {!ready && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">
          أعمدة أدسنس مش موجودة في قاعدة البيانات — طبّق migration <span dir="ltr">0033_ads.sql</span> الأول.
        </p>
      )}

      {notice && (
        <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-800">
          {error}
        </p>
      )}

      <fieldset disabled={!ready || saving} className="mt-4 space-y-4 disabled:opacity-60">
        <label className="block text-sm font-bold text-slate-700">
          Publisher ID
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            dir="ltr"
            placeholder="ca-pub-1234567890123456"
            className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal outline-none focus:border-red-600"
          />
          <span className="mt-1 block text-xs font-normal text-slate-500">من حساب أدسنس: الحساب ← الإعدادات ← معرّف الناشر.</span>
        </label>

        <label className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3">
          <span className="text-sm font-bold text-slate-700">تفعيل أدسنس في الموقع</span>
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} className="h-5 w-5 accent-red-700" />
        </label>

        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="h-11 w-full rounded-xl bg-red-700 px-5 text-sm font-bold text-white transition hover:bg-red-800 disabled:opacity-60 sm:w-auto"
        >
          {saving ? "جاري الحفظ…" : "حفظ إعدادات أدسنس"}
        </button>
      </fieldset>
    </div>
  );
}
