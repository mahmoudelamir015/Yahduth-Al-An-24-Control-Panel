import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { supabaseAdmin } from "@/lib/supabase-server";

function canManage(staff: Awaited<ReturnType<typeof requireStaff>>) {
  return staff.isSuperAdmin || staff.permissions["settings.manage"] || staff.permissions["manage_editorial_board"];
}

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!canManage(staff)) return NextResponse.json({ error: "غير مصرح بإدارة هيئة التحرير" }, { status: 403 });
  const body = await request.json().catch(() => null) as { name?: string; position?: string; bio?: string; avatar_url?: string; display_order?: number; is_active?: boolean } | null;
  const name = body?.name?.trim() ?? "";
  const position = body?.position?.trim() ?? "";
  if (!name || !position) return NextResponse.json({ error: "الاسم والمنصب مطلوبان" }, { status: 400 });
  const { data, error } = await supabaseAdmin().from("editorial_board").insert({
    name,
    position,
    bio: body?.bio?.trim() || null,
    avatar_url: body?.avatar_url?.trim() || null,
    display_order: Number.isFinite(body?.display_order) ? body?.display_order : 0,
    is_active: body?.is_active ?? true,
  }).select("id,name,position").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit({ actor: { id: staff.user.id }, action: "editorial_board.create", targetTable: "editorial_board", targetId: data.id, newData: data, request });
  return NextResponse.json({ member: data }, { status: 201 });
}