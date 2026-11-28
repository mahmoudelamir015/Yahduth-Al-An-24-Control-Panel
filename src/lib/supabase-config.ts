/**
 * إعدادات Supabase للوحة التحكم — مصدر واحد لكل قراءة.
 *
 * نفس المشكلة اللي ظهرت في الموقع العام: القيم المكتوبة في Vercel كثيراً ما
 * تحتوي على مسافة/سطر جديد/علامات تنصيص/سلاش زائد/مسار (/rest/v1)، أو خطأ
 * حرف في اسم المشروع (project ref) — وكلها تجعل الهوست غير صالح فيفشل الطلب
 * برسالة TypeError: fetch failed أو تعذر الاتصال بخدمة تسجيل الدخول.
 *
 * على السيرفر نقرأ بالأقواس المربعة process.env["X"] (وقت التشغيل، لا تُثبَّت
 * وقت البناء). في المتصفح process.env غير موجود، فتُستخدم القيم المحقونة
 * وقت البناء (process.env.NEXT_PUBLIC_X المباشر).
 */

function clean(value: string | undefined): string {
  return (value ?? "").replace(/^[\s"'\x60]+|[\s"'\x60]+$/g, "").trim();
}

/** origin فقط (scheme + host) — يتجاهل أي مسار أو سلاش زائد. */
function normalizeUrl(raw: string): string {
  if (!raw) return "";
  try {
    return new URL(raw.includes("://") ? raw : "https://" + raw).origin;
  } catch {
    return "";
  }
}

/** project ref من مفتاح JWT (المفاتيح القديمة anon/service_role). */
function refFromJwt(value: string): string | null {
  if (!value.startsWith("eyJ")) return null;
  const payload = value.split(".")[1];
  if (!payload) return null;
  try {
    const json = JSON.parse(Buffer.from(payload, "base64").toString("utf8")) as { ref?: string };
    return typeof json.ref === "string" ? json.ref : null;
  } catch {
    return null;
  }
}

/** مشروع Production المعروف (اسم المشروع ليس سراً — ظاهر في الرابط العام). */
const KNOWN_PROJECT_REFS = ["nlkfsychshqumedoeapa"];

function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table: number[][] = Array.from({ length: rows }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j < cols; j += 1) table[0]![j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      table[i]![j] = Math.min(table[i - 1]![j]! + 1, table[i]![j - 1]! + 1, table[i - 1]![j - 1]! + cost);
    }
  }
  return table[rows - 1]![cols - 1]!;
}

/** إصلاح خطأ كتابة في اسم المشروع (فرق حرفين أو أقل). */
function nearestProjectRef(ref: string | null): string | null {
  if (!ref || KNOWN_PROJECT_REFS.includes(ref)) return null;
  let best: { name: string; distance: number } | null = null;
  for (const name of KNOWN_PROJECT_REFS) {
    const distance = editDistance(ref, name);
    if (!best || distance < best.distance) best = { name, distance };
  }
  return best && best.distance <= 2 ? best.name : null;
}

const isBrowser = typeof window !== "undefined";

const runtimeUrl = clean(process.env["NEXT_PUBLIC_SUPABASE_URL"]);
const runtimeAnon = clean(process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"]);
const buildUrl = clean(process.env.NEXT_PUBLIC_SUPABASE_URL);
const buildAnon = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

const rawUrl = runtimeUrl || buildUrl;
const anonKey = runtimeAnon || buildAnon;

const normalizedUrl = normalizeUrl(rawUrl);
const urlRef = normalizedUrl ? new URL(normalizedUrl).hostname.split(".")[0] ?? null : null;
const correctedRef = refFromJwt(anonKey) ?? nearestProjectRef(urlRef);
const supabaseUrl = correctedRef ? "https://" + correctedRef + ".supabase.co" : normalizedUrl;

export const supabaseEnv = {
  isBrowser,
  rawUrl,
  rawUrlPresent: Boolean(rawUrl),
  normalizedUrl,
  url: supabaseUrl,
  urlRef,
  correctedRef,
  refMismatch: Boolean(correctedRef && urlRef && correctedRef !== urlRef),
  anonKey,
  anonKeyPresent: Boolean(anonKey),
  serviceRoleKey: clean(process.env["SUPABASE_SERVICE_ROLE_KEY"]),
} as const;

/** الخطأ الجذري لأي فشل fetch (ENOTFOUND / ETIMEDOUT / UND_ERR_*). */
export function networkErrorCode(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  const cause = (error as Error & { cause?: { code?: string } }).cause;
  if (cause?.code) return cause.code;
  if (error.name === "TimeoutError" || error.name === "AbortError") return "TIMEOUT";
  return null;
}

/** رسالة تشخيصية للمشرف (بدون أي سر) — تظهر في صفحة الدخول عند الفشل. */
export function configHint(): string | null {
  const problems: string[] = [];
  if (!rawUrl) problems.push("NEXT_PUBLIC_SUPABASE_URL فاضي");
  else if (!normalizedUrl) problems.push("NEXT_PUBLIC_SUPABASE_URL غير صالح");
  else if (refMismatchMessage()) problems.push(refMismatchMessage()!);
  if (!anonKey) problems.push("NEXT_PUBLIC_SUPABASE_ANON_KEY فاضي");
  return problems.length > 0 ? problems.join(" | ") : null;
}

function refMismatchMessage(): string | null {
  return correctedRef && urlRef && correctedRef !== urlRef ? "اسم المشروع في الـ URL مكتوب غلط (" + urlRef + ") وتم استخدام " + correctedRef : null;
}
