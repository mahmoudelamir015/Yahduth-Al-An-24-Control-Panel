import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["messages.manage"]) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const form = await request.formData();
  const id = String(form.get("id") ?? "").trim();
  if (!id) return NextResponse.json({ error: "معرّف الرسالة مطلوب" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: message } = await admin.from("contact_messages").select("name,email,subject").eq("id", id).maybeSingle();
  const { error } = await admin.from("contact_messages").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: "contact_message.delete", targetTable: "contact_messages", targetId: id, oldData: message, request });

  return redirectTo(request, "/messages");
}
