import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

/**
 * لوجو لوحة التحكم — للمدير العام فقط (server-side check).
 *
 * • رفع جديد: رفع موقع (signed upload) لـ Cloudinary من السيرفر، والمفتاح
 *   السري مش بيوصل للمتصفح أبداً.
 * • استعادة الافتراضي: بنمسح panel_logo_url من appearance، فترجع الواجهة
 *   للوجو الموجود في public تلقائياً.
 */

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
const MAX_BYTES = 2 * 1024 * 1024;

async function readAppearance(): Promise<Record<string, unknown>> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("site_settings").select("appearance").eq("id", true).maybeSingle<{ appearance: unknown }>();
  const appearance = data?.appearance;
  return appearance && typeof appearance === "object" ? { ...(appearance as Record<string, unknown>) } : {};
}

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.isSuperAdmin) {
    return NextResponse.json({ error: "لوجو اللوحة متاح للمدير العام فقط" }, { status: 403 });
  }

  const admin = supabaseAdmin();
  const form = await request.formData();
  const previous = await readAppearance();

  // استعادة اللوجو الافتراضي.
  if (form.get("reset") === "1") {
    const next = { ...previous };
    delete next.panel_logo_url;
    const { error } = await admin
      .from("site_settings")
      .upsert({ id: true, appearance: next, updated_at: new Date().toISOString() });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await logAudit({
      actor: { id: staff.user.id },
      action: "settings.panel_logo.reset",
      targetTable: "site_settings",
      targetId: "true",
      oldData: { panel_logo_url: previous.panel_logo_url ?? null },
      newData: { panel_logo_url: null },
      request,
    });
    return redirectTo(request, "/settings?panelLogo=reset");
  }

  const file = form.get("logo");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "لم يتم اختيار ملف" }, { status: 400 });
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json({ error: "صيغة الصورة غير مدعومة (PNG أو JPG أو WebP أو SVG)" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "حجم الصورة أكبر من 2 ميجابايت" }, { status: 400 });
  }

  const cloudName = process.env["CLOUDINARY_CLOUD_NAME"];
  const apiKey = process.env["CLOUDINARY_API_KEY"];
  const apiSecret = process.env["CLOUDINARY_API_SECRET"];
  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json({ error: "إعدادات Cloudinary غير مكتملة على السيرفر" }, { status: 503 });
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "yahduth-admin/panel-logo";
  const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`).digest("hex");

  const uploadForm = new FormData();
  uploadForm.set("file", new Blob([Buffer.from(await file.arrayBuffer())], { type: file.type }), file.name);
  uploadForm.set("api_key", apiKey);
  uploadForm.set("timestamp", String(timestamp));
  uploadForm.set("folder", folder);
  uploadForm.set("signature", signature);

  const upload = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: "POST",
    body: uploadForm,
  });
  const uploadResult = (await upload.json().catch(() => null)) as { secure_url?: string; error?: { message?: string } } | null;
  if (!upload.ok || !uploadResult?.secure_url) {
    return NextResponse.json({ error: uploadResult?.error?.message ?? "تعذر رفع اللوجو" }, { status: 400 });
  }

  const { error } = await admin
    .from("site_settings")
    .upsert({ id: true, appearance: { ...previous, panel_logo_url: uploadResult.secure_url }, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({
    actor: { id: staff.user.id },
    action: "settings.panel_logo.update",
    targetTable: "site_settings",
    targetId: "true",
    oldData: { panel_logo_url: previous.panel_logo_url ?? null },
    newData: { panel_logo_url: uploadResult.secure_url },
    request,
  });

  return redirectTo(request, "/settings?panelLogo=1");
}
