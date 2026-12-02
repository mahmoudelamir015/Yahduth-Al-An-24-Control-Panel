import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function PATCH(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["media.manage"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "ليس لديك صلاحية إدارة مكتبة الوسائط" }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as { ids?: unknown; altText?: unknown } | null;
  const ids = Array.isArray(body?.ids)
    ? [...new Set(body.ids.filter((id): id is string => typeof id === "string" && id.length > 0))]
    : [];
  if (ids.length === 0 || ids.length > 300 || typeof body?.altText !== "string") {
    return NextResponse.json({ error: "حدد وسائط صالحة واكتب نصًا بديلاً" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: media, error: readError } = await admin.from("media").select("id,alt_text").in("id", ids);
  if (readError) return NextResponse.json({ error: readError.message }, { status: 400 });
  if (!media || media.length !== ids.length) return NextResponse.json({ error: "بعض الوسائط المحددة غير موجودة" }, { status: 404 });

  const altText = body.altText.trim() || null;
  const { error } = await admin.from("media").update({ alt_text: altText }).in("id", ids);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await Promise.all(media.map((item) => logAudit({
    actor: { id: staff.user.id },
    action: "media.update_alt_text",
    targetTable: "media",
    targetId: item.id,
    oldData: { alt_text: item.alt_text },
    newData: { alt_text: altText },
    request,
  })));

  return NextResponse.json({ ok: true, updated: ids.length, altText });
}