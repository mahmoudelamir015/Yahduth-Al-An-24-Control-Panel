import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { supabaseAdmin } from "@/lib/supabase-server";

function canManage(staff: Awaited<ReturnType<typeof requireStaff>>) {
  return staff.isSuperAdmin || staff.permissions["settings.manage"] || staff.permissions["manage_editorial_board"];
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!canManage(staff)) return NextResponse.json({ error: "غير مصرح بإدارة هيئة التحرير" }, { status: 403 });
  const { id } = await params;
  const body = await request.json().catch(() => null) as { name?: string; position?: string; bio?: string; avatar_url?: string; display_order?: number; is_active?: boolean } | null;
  if (!body) return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  const updates: Record<string, unknown> = {};
  if (typeof body.name === "string") updates.name = body.name.trim();
  if (typeof body.position === "string") updates.position = body.position.trim();
  if (typeof body.bio === "string") updates.bio = body.bio.trim() || null;
  if (typeof body.avatar_url === "string") updates.avatar_url = body.avatar_url.trim() || null;
  if (typeof body.display_order === "number" && Number.isFinite(body.display_order)) updates.display_order = body.display_order;
  if (typeof body.is_active === "boolean") updates.is_active = body.is_active;
  if (updates.name === "" || updates.position === "") return NextResponse.json({ error: "الاسم والمنصب مطلوبان" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: previous } = await admin.from("editorial_board").select("*").eq("id", id).maybeSingle();
  if (!previous) return NextResponse.json({ error: "العضو غير موجود" }, { status: 404 });
  const { data, error } = await admin.from("editorial_board").update(updates).eq("id", id).select("id,name,position").maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit({ actor: { id: staff.user.id }, action: "editorial_board.update", targetTable: "editorial_board", targetId: id, oldData: previous, newData: data, request });
  return NextResponse.json({ member: data });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!canManage(staff)) return NextResponse.json({ error: "غير مصرح بإدارة هيئة التحرير" }, { status: 403 });
  const { id } = await params;
  const admin = supabaseAdmin();
  const { data: previous } = await admin.from("editorial_board").select("id,name,position").eq("id", id).maybeSingle();
  if (!previous) return NextResponse.json({ error: "العضو غير موجود" }, { status: 404 });
  const { error } = await admin.from("editorial_board").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit({ actor: { id: staff.user.id }, action: "editorial_board.delete", targetTable: "editorial_board", targetId: id, oldData: previous, request });
  return NextResponse.json({ ok: true });
}