import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeEgyptianPhone } from "@/lib/phone";

/**
 * حفظ رقم موبايل الموظف في profiles.phone.
 *
 * الدخول بقى بالبريد وكلمة المرور لكل الموظفين (اتأكد قرار المالك)، فالرقم
 * هنا بيانات تواصل للوحة بس، ومش بنكتبه في auth.users خلاص.
 *
 * الرقم الفاضي = مسح الرقم. أي رقم غير صالح = خطأ واضح بدون كتابة.
 */
export interface PhoneSyncResult {
  ok: boolean;
  phone: string | null;
  error?: string;
}

export async function syncStaffPhone(
  admin: SupabaseClient,
  userId: string,
  rawPhone: string,
): Promise<PhoneSyncResult> {
  const trimmed = rawPhone.trim();

  if (trimmed.length === 0) {
    const { error } = await admin.from("profiles").update({ phone: null }).eq("id", userId);
    if (error) return { ok: false, phone: null, error: error.message };
    return { ok: true, phone: null };
  }

  const phone = normalizeEgyptianPhone(trimmed);
  if (!phone) {
    return { ok: false, phone: null, error: "رقم الموبايل غير صالح. مثال: 01012345678" };
  }

  const { error } = await admin.from("profiles").update({ phone }).eq("id", userId);
  if (error) {
    const duplicate = /duplicate|unique|already/i.test(error.message) || error.code === "23505";
    return {
      ok: false,
      phone: null,
      error: duplicate ? "الرقم مستخدم بالفعل عند موظف آخر" : error.message,
    };
  }
  return { ok: true, phone };
}
