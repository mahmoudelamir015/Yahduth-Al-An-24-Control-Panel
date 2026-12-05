/**
 * «نبض اليوم» — أنواع الإعدادات وقائمة المدن.
 *
 * قائمة المدن هنا منسوخة حرفياً من ملف الموقع العام
 * (src/data/nabd/cities.json: 27 محافظة و44 مدينة). نفس الشرائح (slugs) بالظبط
 * عشان القيمة اللي بتتخزن في site_settings.nabd.defaultCity تفتح نفس المدينة
 * على الموقع، من غير أي تحويل أو تخمين.
 *
 * إعدادات الشريط بتتخزن في عمود واحد: site_settings.nabd
 *   {"enabled": true, "prayers": true, "cityPicker": true, "install": true, "defaultCity": "kom-ombo"}
 */

import citiesDoc from "@/data/nabd/cities.json";

export interface NadbSettings {
  /** الشريط كله ظاهر أو متوقف. */
  enabled: boolean;
  /** قسم مواقيت الصلاة. */
  prayers: boolean;
  /** زر «تغيير المدينة» للزائر. */
  cityPicker: boolean;
  /** زرار تثبيت التطبيق (كارت أندرويد أسفل الشاشة). */
  install: boolean;
  /** شريحة المدينة الافتراضية (slug من cities.json). */
  defaultCity: string;
}

export interface NadbCity {
  slug: string;
  name: string;
  lat: number;
  lon: number;
  governorate: string;
  governorateId: string;
}

export interface NadbGovernorate {
  id: string;
  name: string;
  cities: NadbCity[];
}

interface CitiesDoc {
  v?: number;
  timezone?: string;
  defaultCity: string;
  governorates: { id: string; name: string; cities: { slug: string; name: string; lat: number; lon: number }[] }[];
}

const doc = citiesDoc as CitiesDoc;

export const NABD_TIMEZONE = doc.timezone ?? "Africa/Cairo";

/**
 * الافتراضي زي الموقع بالظبط: لو القيمة ناقصة أو تالفة، الشريط يشتغل بكل
 * أقسامه بدل ما يختفي. الموقع بيعمل نفس الحاجة (fail-open).
 */
export const nabdDefaults: NadbSettings = {
  enabled: true,
  prayers: true,
  cityPicker: true,
  install: true,
  defaultCity: doc.defaultCity,
};

export const nabdGovernorates: NadbGovernorate[] = doc.governorates.map((governorate) => ({
  id: governorate.id,
  name: governorate.name,
  cities: governorate.cities.map((city) => ({
    ...city,
    governorate: governorate.name,
    governorateId: governorate.id,
  })),
}));

export const nabdCities: NadbCity[] = nabdGovernorates.flatMap((governorate) => governorate.cities);

export function cityBySlug(slug: string): NadbCity | undefined {
  return nabdCities.find((city) => city.slug === slug);
}

/**
 * نفس منطق الموقع: أي مفتاح ناقص أو من نوع غلط يرجع للافتراضي، وأي مدينة
 * مش في القائمة ترجع للمدينة الافتراضية. القيمة الفاضية أو غير الموجودة
 * مش بتكسر الصفحة.
 */
export function coerceNabdSettings(raw: unknown): NadbSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...nabdDefaults };
  const value = raw as Record<string, unknown>;
  const bool = (key: "enabled" | "prayers" | "cityPicker" | "install") =>
    typeof value[key] === "boolean" ? (value[key] as boolean) : nabdDefaults[key];
  const city = typeof value["defaultCity"] === "string" ? value["defaultCity"] : nabdDefaults.defaultCity;
  return {
    enabled: bool("enabled"),
    prayers: bool("prayers"),
    cityPicker: bool("cityPicker"),
    install: bool("install"),
    defaultCity: cityBySlug(city) ? city : nabdDefaults.defaultCity,
  };
}

/**
 * صلاحية إدارة القسم — نفس نمط باقي صفحات الإعدادات: المدير العام دايمًا،
 * أو صاحب «إعدادات الموقع» الأشمل، أو صاحب صلاحية «إدارة نبض اليوم» نفسها.
 */
export function canManageNabd(permissions: Record<string, boolean>, isSuperAdmin: boolean): boolean {
  return Boolean(isSuperAdmin || permissions["settings.manage"] || permissions["settings.nabd"]);
}
