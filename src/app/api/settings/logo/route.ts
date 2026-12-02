import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["settings.manage"] && !staff.permissions["settings.site"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const form = await request.formData();
  const file = form.get("logo");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "لم يتم اختيار ملف" }, { status: 400 });
  }
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    return NextResponse.json({ error: "صيغة الصورة غير مدعومة" }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const timestamp = Math.floor(Date.now() / 1000);
  const signatureBase = `folder=yahduth-admin&timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`;
  const signature = createHash("sha1").update(signatureBase).digest("hex");

  const uploadForm = new FormData();
  uploadForm.set("file", new Blob([bytes], { type: file.type }), file.name);
  uploadForm.set("api_key", process.env.CLOUDINARY_API_KEY!);
  uploadForm.set("timestamp", String(timestamp));
  uploadForm.set("folder", "yahduth-admin");
  uploadForm.set("signature", signature);

  const upload = await fetch(
    `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`,
    { method: "POST", body: uploadForm },
  );
  const uploadResult = await upload.json();
  if (!upload.ok || !uploadResult.secure_url) {
    return NextResponse.json({ error: uploadResult.error?.message || "تعذر رفع اللوجو" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: previous } = await admin.from("site_settings").select("logo_url").eq("id", true).maybeSingle();
  const { error } = await admin.from("site_settings").upsert({
    id: true,
    logo_url: uploadResult.secure_url,
    updated_at: new Date().toISOString(),
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit({ actor: { id: staff.user.id }, action: "settings.logo.update", targetTable: "site_settings", targetId: "true", oldData: previous, newData: { logo_url: uploadResult.secure_url }, request });
  return redirectTo(request, "/settings?logo=1");
}
