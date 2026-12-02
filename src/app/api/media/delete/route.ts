import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

/**
 * حذف وسيط من Cloudinary ثم من جدول media.
 * محمي بصلاحية media.delete (للأدمن فقط — مش ضمن صلاحيات الـ Editor).
 */
export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["media.delete"] && !staff.permissions["media.manage"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "ليس لديك صلاحية حذف الوسائط (media.delete)" }, { status: 403 });
  }

  let body: { id?: string } = {};
  try {
    body = (await request.json()) as { id?: string };
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const id = (body.id ?? "").trim();
  if (!id) return NextResponse.json({ error: "معرّف الوسيط مطلوب" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: media, error: readError } = await admin
    .from("media")
    .select("id, public_id, resource_type")
    .eq("id", id)
    .maybeSingle();
  if (readError) return NextResponse.json({ error: readError.message }, { status: 400 });
  if (!media) return NextResponse.json({ error: "الوسيط غير موجود" }, { status: 404 });

  const row = media as { id: string; public_id: string | null; resource_type: "image" | "video" };

  let cloudinaryDeleted = false;
  if (row.public_id) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json({ error: "إعدادات Cloudinary غير مكتملة على السيرفر" }, { status: 500 });
    }
    const timestamp = Math.floor(Date.now() / 1000);
    // ترتيب المعاملات أبجدي إجباري: public_id ثم timestamp.
    const signature = createHash("sha1")
      .update(`public_id=${row.public_id}&timestamp=${timestamp}${apiSecret}`)
      .digest("hex");
    const form = new URLSearchParams({
      public_id: row.public_id,
      timestamp: String(timestamp),
      api_key: apiKey,
      signature,
    });
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${row.resource_type}/destroy`, {
      method: "POST",
      body: form,
    });
    const result = (await response.json().catch(() => ({}))) as { result?: string };
    if (!response.ok) {
      return NextResponse.json({ error: "تعذر حذف الوسيط من Cloudinary" }, { status: 502 });
    }
    // not found معناها الملف مش موجود أصلاً — نكمل حذف الصف.
    cloudinaryDeleted = result.result === "ok" || result.result === "not found";
  }

  const { error: deleteError } = await admin.from("media").delete().eq("id", id);
  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 400 });

  await logAudit({
    actor: { id: staff.user.id },
    action: "media.delete",
    targetTable: "media",
    targetId: id,
    oldData: { public_id: row.public_id, resource_type: row.resource_type },
    request,
  });

  return NextResponse.json({ ok: true, cloudinaryDeleted });
}
