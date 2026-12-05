import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

const MODERATION_STATUSES = ["pending", "approved", "spam"] as const;

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["comments.moderate"]) {
    return NextResponse.json({ error: "غير مصرح بمراجعة التعليقات." }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as { status?: string } | null;
  if (!body || !MODERATION_STATUSES.includes(body.status as typeof MODERATION_STATUSES[number])) {
    return NextResponse.json({ error: "حالة التعليق غير صالحة." }, { status: 400 });
  }

  const { id } = await params;
  const admin = supabaseAdmin();
  const { data: previous, error: previousError } = await admin.from("comments").select("id,status").eq("id", id).maybeSingle();
  if (previousError) return NextResponse.json({ error: `تعذر قراءة التعليق: ${previousError.message}` }, { status: 500 });
  if (!previous) return NextResponse.json({ error: "التعليق غير موجود." }, { status: 404 });

  const status = body.status as typeof MODERATION_STATUSES[number];
  const { data, error } = await admin.from("comments").update({
    status,
    approved_at: status === "approved" ? new Date().toISOString() : null,
    approved_by: status === "approved" ? staff.user.id : null,
  }).eq("id", id).select("id,status").maybeSingle();
  if (error || !data) return NextResponse.json({ error: error?.message ?? "تعذر تحديث التعليق." }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: `comment.${status}`, targetTable: "comments", targetId: id, oldData: previous, newData: data, request });
  return NextResponse.json({ comment: data });
}