/**
 * تطبيع أرقام الموبايل المصرية إلى صيغة E.164 (+20xxxxxxxxxx).
 *
 * Supabase Auth بيخزّن رقم الموبايل بصيغة دولية، فأي رقم محلي (01xxxxxxxxx)
 * لازم يتحوّل قبل signInWithPassword، وإلا الدخول بيرجع invalid_credentials
 * رغم إن الرقم صح.
 *
 * المقبول: 01012345678 · 1012345678 · 201012345678 · +201012345678 · 00201012345678
 * (مع مسافات أو شرطات أو أقواس).
 */
const EGYPT_MOBILE = /^\+201[0125]\d{8}$/;

export function normalizeEgyptianPhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, "");
  if (!cleaned) return null;

  let value = cleaned;
  if (value.startsWith("00")) value = `+${value.slice(2)}`;
  if (!value.startsWith("+")) {
    if (value.startsWith("20")) value = `+${value}`;
    else if (value.startsWith("0")) value = `+20${value.slice(1)}`;
    else if (value.startsWith("1")) value = `+20${value}`;
  }
  return EGYPT_MOBILE.test(value) ? value : null;
}
