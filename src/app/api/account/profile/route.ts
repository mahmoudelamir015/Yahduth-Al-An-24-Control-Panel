import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request) {
  const staff = await requireStaff();
  const form = await request.formData();
  const fullName = String(form.get("fullName") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const avatarUrlInput = String(form.get("avatarUrl") ?? "").trim();
  const avatarFile = form.get("avatar");

  if (!fullName) return NextResponse.json({ error: "الاسم مطلوب" }, { status: 400 });
  if (password && password.length < 8) return NextResponse.json({ error: "كلمة المرور لازم تكون 8 أحرف على الأقل" }, { status: 400 });
  if (avatarUrlInput && !/^https:\/\//i.test(avatarUrlInput)) return NextResponse.json({ error: "رابط الصورة لازم يبدأ بـ HTTPS" }, { status: 400 });
  if (avatarFile instanceof File && avatarFile.size > 5 * 1024 * 1024) return NextResponse.json({ error: "حجم الصورة يتجاوز 5 ميجابايت" }, { status: 400 });

  let avatarUrl = avatarUrlInput || null;
  if (avatarFile instanceof File && avatarFile.size > 0) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(avatarFile.type)) return NextResponse.json({ error: "صيغة الصورة غير مدعومة" }, { status: 400 });
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) return NextResponse.json({ error: "إعدادات Cloudinary غير مكتملة" }, { status: 500 });

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `yahduth-alan/${staff.user.id.slice(0, 8)}/avatars`;
    const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`).digest("hex");
    const upload = new FormData();
    upload.set("file", avatarFile);
    upload.set("api_key", apiKey);
    upload.set("timestamp", String(timestamp));
    upload.set("folder", folder);
    upload.set("signature", signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: "POST", body: upload });
    const result = await response.json().catch(() => null) as { secure_url?: string; error?: { message?: string } } | null;
    if (!response.ok || !result?.secure_url) return NextResponse.json({ error: result?.error?.message ?? "تعذر رفع الصورة" }, { status: 502 });
    avatarUrl = result.secure_url;
  }

  const admin = supabaseAdmin();
  const { data: previous } = await admin.from("profiles").select("full_name,avatar_url").eq("id", staff.user.id).maybeSingle();
  const { error: profileError } = await admin.from("profiles").update({ full_name: fullName, avatar_url: avatarUrl }).eq("id", staff.user.id);
  if (profileError) return NextResponse.json({ error: profileError.message }, { status: 400 });

  if (password) {
    const { error } = await admin.auth.admin.updateUserById(staff.user.id, { password });
    if (error) return NextResponse.json({ error: `تم حفظ بيانات الملف، لكن تعذر تغيير كلمة المرور: ${error.message}` }, { status: 400 });
  }

  await logAudit({ actor: { id: staff.user.id }, action: "account.profile.update", targetTable: "profiles", targetId: staff.user.id, oldData: previous, newData: { full_name: fullName, avatar_url: avatarUrl, password_changed: Boolean(password) }, request });
  return redirectTo(request, "/account?saved=1");
}