"use client";

import { ChevronDown, Download, MapPin, Radio, X } from "lucide-react";
import { useState } from "react";
import type { NadbGovernorate, NadbSettings } from "@/lib/nabd";

interface Props {
  initial: NadbSettings;
  governorates: NadbGovernorate[];
  /** false = عمود site_settings.nabd مش موجود، فالحفظ متوقف. */
  ready: boolean;
}

/** القيم اللي بتظهر في المعاينة (مثال ثابت — المعاينة شكل، مش حساب مواقيت). */
const SAMPLE_PRAYER = { name: "العصر", time: "٢:٤٠ م", countdown: "٠١:٢٥" };

/**
 * إعدادات شريط «نبض اليوم»: المفتاح الرئيسي + المواقيت + تغيير المدينة +
 * المدينة الافتراضية، مع معاينة حية بتتغير مع كل ضغطة قبل الحفظ.
 */
export function NabdSettingsForm({ initial, governorates, ready }: Props) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [prayers, setPrayers] = useState(initial.prayers);
  const [cityPicker, setCityPicker] = useState(initial.cityPicker);
  const [installEnabled, setInstallEnabled] = useState(initial.install);
  const [defaultCity, setDefaultCity] = useState(initial.defaultCity);
  const [saving, setSaving] = useState(false);

  const cityName =
    governorates.flatMap((governorate) => governorate.cities).find((city) => city.slug === defaultCity)?.name ??
    defaultCity;

  return (
    <form
      action="/api/settings/nabd"
      method="post"
      onSubmit={() => setSaving(true)}
      className="space-y-6 rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="space-y-3">
        <ToggleRow
          name="enabled"
          label="شريط نبض اليوم"
          hint="المفتاح الرئيسي: لو اتقفل، الشريط كله يختفي من الموقع العام."
          checked={enabled}
          disabled={!ready}
          onChange={setEnabled}
        />

        <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
          {!enabled && (
            <p className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-slate-600">
              الشريط مقفول دلوقتي — الإعدادات اللي تحت محفوظة زي ما هي، وهتشتغل بيها أول ما تشغّله تاني.
            </p>
          )}

          <ToggleRow
            name="prayers"
            label="قسم المواقيت"
            hint="مواقيت الصلاة الستة وعدّاد الصلاة التالية."
            checked={prayers}
            disabled={!ready}
            onChange={setPrayers}
          />

          <ToggleRow
            name="cityPicker"
            label="زر «تغيير المدينة»"
            hint="الزائر يقدر يختار محافظته ومدينته من الشريط."
            checked={cityPicker}
            disabled={!ready}
            onChange={setCityPicker}
          />

          <ToggleRow
            name="install"
            label="زرار تثبيت التطبيق"
            hint="كارت أسفل شاشة الموبايل بيقترح على الزائر يثبّت الموقع كتطبيق."
            checked={installEnabled}
            disabled={!ready}
            onChange={setInstallEnabled}
          />

          <label className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
            <span>
              <span className="block font-medium text-slate-800">المدينة الافتراضية</span>
              <span className="mt-1 block text-sm text-slate-500">
                دي المدينة اللي بيشوفها كل زائر لسه ما اختارش مدينته.
              </span>
            </span>
            <select
              name="defaultCity"
              value={defaultCity}
              disabled={!ready}
              onChange={(event) => setDefaultCity(event.target.value)}
              className="h-11 w-full max-w-64 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-red-600 disabled:bg-slate-100"
            >
              {governorates.map((governorate) => (
                <optgroup key={governorate.id} label={governorate.name}>
                  {governorate.cities.map((city) => (
                    <option key={city.slug} value={city.slug}>
                      {city.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="space-y-3 border-t border-slate-100 pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-bold text-slate-900">معاينة الشريط</h2>
          <span className="text-xs text-slate-500">معاينة تقريبية بالشكل اللي هيظهر بيه على الموقع</span>
        </div>
        <NabdPreview
          enabled={enabled}
          prayers={prayers}
          cityPicker={cityPicker}
          install={installEnabled}
          cityName={cityName}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
        <button
          type="submit"
          disabled={saving || !ready}
          className="h-10 rounded-lg bg-red-700 px-5 font-bold text-white hover:bg-red-800 disabled:opacity-60"
        >
          {saving ? "جارٍ الحفظ…" : "حفظ إعدادات نبض اليوم"}
        </button>
        {!ready && (
          <span className="text-sm font-bold text-amber-700">
            الحفظ متوقف لحد ما migration <span dir="ltr">0035_nabd_admin.sql</span> يتطبّق على قاعدة البيانات.
          </span>
        )}
      </div>
    </form>
  );
}

function ToggleRow({
  name,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  name: string;
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3">
      <span>
        <span className="block font-medium text-slate-800">{label}</span>
        <span className="mt-1 block text-sm text-slate-500">{hint}</span>
      </span>
      <input
        type="checkbox"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-5 w-5 accent-red-700"
      />
    </label>
  );
}

/**
 * معاينة مصغّرة للشريط بألوان الموقع الفعلية: خلفية كريمي #fdfbf7، شارة
 * تدرّج عنابي، حدود #e1e7ef، ونص #0f1729 مع #5a687c للنص الهادئ.
 */
function NabdPreview({
  enabled,
  prayers,
  cityPicker,
  install,
  cityName,
}: {
  enabled: boolean;
  prayers: boolean;
  cityPicker: boolean;
  install: boolean;
  cityName: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-100/70 p-3">
      <div className="overflow-hidden rounded-lg border" style={{ borderColor: "#e1e7ef" }}>
        <div
          dir="rtl"
          role="img"
          aria-label="معاينة شريط نبض اليوم"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2"
          style={{
            background: "#fdfbf7",
            color: "#0f1729",
            minHeight: 42,
            opacity: enabled ? 1 : 0.45,
          }}
        >
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold text-white"
            style={{ background: "linear-gradient(270deg, #39111d, #642033, #7a2a3f)" }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#fab429" }} />
            نبض اليوم
          </span>

          {prayers ? (
            <>
              <span className="text-xs font-bold">الصلاة التالية: {SAMPLE_PRAYER.name}</span>
              <span className="text-xs font-bold tabular-nums">{SAMPLE_PRAYER.time}</span>
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                style={{ background: "#ffffff", border: "1px solid #e1e7ef", color: "#7a2a3f" }}
              >
                باقي {SAMPLE_PRAYER.countdown}
              </span>
            </>
          ) : (
            <span className="text-xs" style={{ color: "#5a687c" }}>
              قسم المواقيت مقفول
            </span>
          )}

          <span className="flex-1" />

          {cityPicker && (
            <span
              className="inline-flex items-center gap-1 rounded-md border bg-white px-2 py-1 text-[11px] font-bold"
              style={{ borderColor: "#e1e7ef", color: "#5a687c" }}
            >
              <MapPin size={12} aria-hidden />
              تغيير المدينة
            </span>
          )}
          <span className="text-[11px] font-bold" style={{ color: "#7a2a3f" }}>
            {cityName}
          </span>
          <ChevronDown size={14} aria-hidden style={{ color: "#5a687c" }} />
        </div>

        {install && (
          <div
            className="flex items-center gap-2 px-3 py-2"
            style={{ borderTop: "1px solid #e1e7ef", background: "#ffffff", opacity: enabled ? 1 : 0.45 }}
          >
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
              style={{ background: "linear-gradient(270deg, #39111d, #7a2a3f)" }}
            >
              <Download size={14} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-extrabold" style={{ color: "#0f1729" }}>
                ثبّت تطبيق يحدث الآن 24
              </span>
              <span className="block truncate text-[10px]" style={{ color: "#5a687c" }}>
                أسرع وأخف، ويفتح من غير إنترنت
              </span>
            </span>
            <span
              className="shrink-0 rounded-full px-2 py-1 text-[10px] font-extrabold text-white"
              style={{ background: "#7a2a3f" }}
            >
              تثبيت
            </span>
            <X size={13} aria-hidden style={{ color: "#5a687c" }} />
          </div>
        )}
      </div>

      <p className="mt-2 flex items-center gap-2 text-xs font-bold" style={{ color: enabled ? "#0f766e" : "#b91c1c" }}>
        <Radio size={14} aria-hidden />
        {enabled ? "الشريط هيظهر للزوار بالشكل ده." : "الشريط متوقف — مش هيظهر للزوار خالص."}
      </p>
    </div>
  );
}
