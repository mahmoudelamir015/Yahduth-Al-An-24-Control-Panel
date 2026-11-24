import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["settings.manage"]) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const form = await request.formData();
  const id = String(form.get("id") ?? "").trim();
  if (!id) return NextResponse.json({ error: "معرّف الرسالة مطلوب" }, { status: 400 });

  const admin = supabaseAdmin();
  const { error } = await admin.from("contact_messages").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return redirectTo(request, "/messages");
}
