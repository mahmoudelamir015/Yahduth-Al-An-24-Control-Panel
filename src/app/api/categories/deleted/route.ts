import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function GET() {
  const staff = await requireStaff();
  if (!staff.isSuperAdmin) {
    return NextResponse.json({ error: "سلة الأقسام متاحة للمدير العام فقط" }, { status: 403 });
  }

  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from("categories")
    .select("id,slug,name,description,sort_order,is_active,deleted_at,created_at,updated_at")
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ categories: data ?? [] });
}
