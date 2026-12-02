import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function GET() {
  const staff = await requireStaff();
  if (!staff.isSuperAdmin && !staff.permissions["media.manage"] && !staff.permissions["media.upload"] && !staff.permissions["articles.create"] && !staff.permissions["articles.edit"]) {
    return NextResponse.json({ error: "ليس لديك صلاحية اختيار وسائط" }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin().from("media")
    .select("id,url,resource_type,alt_text,format,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ media: data ?? [] });
}