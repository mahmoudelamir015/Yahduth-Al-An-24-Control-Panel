import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function GET(request: Request) {
  const staff = await requireStaff();
  if (!staff.isSuperAdmin) {
    return NextResponse.json({ error: "سلة المحذوفات متاحة للمدير العام فقط" }, { status: 403 });
  }

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const limit = 20;
  const from = (page - 1) * limit;
  const admin = supabaseAdmin();
  // articles فيها علاقتين بـ profiles (author_id و trashed_by)، فلازم نحدد العلاقة بالاسم
  // وإلا PostgREST بيرجع PGRST201: more than one relationship was found.
  const { data, count, error } = await admin
    .from("articles")
    .select(
      "id,slug,title,category_id,status,archive_reason,trashed_by,trashed_at,author_id,updated_at,categories(name,slug),trashed_profile:profiles!articles_trashed_by_fkey(full_name)",
      { count: "exact" },
    )
    .eq("status", "trash")
    .order("trashed_at", { ascending: false })
    .range(from, from + limit - 1);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ articles: data ?? [], page, limit, total: count ?? 0 });
}
