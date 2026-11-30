import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

interface RegisterBody {
  url?: string;
  publicId?: string;
  resourceType?: string;
  format?: string;
  width?: number;
  height?: number;
  duration?: number;
  sizeBytes?: number;
  altText?: string;
  articleId?: string;
}

/** حفظ نتيجة الرفع في جدول media وربطها بالمقال في article_media. */
export async function POST(request: Request) {
  const staff = await requireStaff();
  const canUpload = staff.permissions["media.upload"] || staff.permissions["articles.create"] || staff.permissions["articles.edit"];
  if (!canUpload) {
    return NextResponse.json({ error: "ليس لديك صلاحية حفظ الوسائط" }, { status: 403 });
  }

  let body: RegisterBody;
  try {
    body = (await request.json()) as RegisterBody;
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const url = (body.url ?? "").trim();
  if (!/^https:\/\//.test(url)) {
    return NextResponse.json({ error: "رابط الوسيط غير صالح" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: media, error } = await admin
    .from("media")
    .insert({
      url,
      public_id: body.publicId ?? null,
      resource_type: body.resourceType === "video" ? "video" : "image",
      format: body.format ?? null,
      width: Number.isFinite(body.width) ? body.width : null,
      height: Number.isFinite(body.height) ? body.height : null,
      duration: Number.isFinite(body.duration) ? body.duration : null,
      size_bytes: Number.isFinite(body.sizeBytes) ? body.sizeBytes : null,
      alt_text: body.altText ?? null,
      uploaded_by: staff.user.id,
    })
    .select("id, url, public_id, resource_type, format, width, height, duration")
    .maybeSingle();

  if (error || !media) {
    return NextResponse.json({ error: error?.message ?? "تعذر حفظ الوسيط" }, { status: 400 });
  }

  // ربط بالمقال (لو المقال محفوظ؛ المقال الجديد بيربط بعد أول حفظ).
  if (body.articleId) {
    const { count } = await admin
      .from("article_media")
      .select("media_id", { count: "exact", head: true })
      .eq("article_id", body.articleId);
    await admin
      .from("article_media")
      .insert({ article_id: body.articleId, media_id: media.id, position: count ?? 0 });
  }

  await logAudit({
    actor: { id: staff.user.id },
    action: "media.upload",
    targetTable: "media",
    targetId: media.id,
    newData: { resource_type: media.resource_type, format: media.format, width: media.width, height: media.height, article_id: body.articleId ?? null },
    request,
  });

  return NextResponse.json({ media });
}
