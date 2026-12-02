import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeEgyptianPhone } from "@/lib/phone";

/**
 * مزامنة رقم الموبايل بين profiles و auth.users.
 *
 * الدخول بالرقم بيتم من Supabase Auth (signInWithPassword({ phone }))، فالرقم
 * لازم يكون موجود في auth.users. وبنحفظه كمان في profiles عشان اللوحة تعرضه.
 *
 * الرقم الفاضي = مسح الرقم من الاتنين (الموظف يرجع يدخل بالبريد بس).
 * أي رقم غير صالح = خطأ واضح، ومفيش كتابة في أي مكان.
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
    const { error: authError } = await admin.auth.admin.updateUserById(userId, { phone: "" });
    if (authError && !/phone/i.test(authError.message)) {
      return { ok: false, phone: null, error: authError.message };
    }
    await admin.from("profiles").update({ phone: null }).eq("id", userId);
    return { ok: true, phone: null };
  }

  const phone = normalizeEgyptianPhone(trimmed);
  if (!phone) {
    return { ok: false, phone: null, error: "رقم الموبايل غير صالح. مثال: 01012345678" };
  }

  // auth.users الأول: لو Supabase رفض (رقم مستخدم عند موظف تاني) مانكتبش في profiles.
  const { error: authError } = await admin.auth.admin.updateUserById(userId, { phone });
  if (authError) {
    const duplicate = /already|registered|exists|duplicate/i.test(authError.message);
    return {
      ok: false,
      phone: null,
      error: duplicate ? "الرقم مستخدم بالفعل عند موظف آخر" : authError.message,
    };
  }

  const { error: profileError } = await admin.from("profiles").update({ phone }).eq("id", userId);
  if (profileError) {
    return { ok: false, phone: null, error: profileError.message };
  }
  return { ok: true, phone };
}
