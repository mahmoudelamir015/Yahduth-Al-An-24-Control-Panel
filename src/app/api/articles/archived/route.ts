import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function GET(request: Request) {
  const staff = await requireStaff();
  const url = new URL(request.url);
  const reason = url.searchParams.get("reason");
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const limit = 20;
  const from = (page - 1) * limit;

  const canSeeAll = staff.permissions["articles.edit"] || staff.permissions["articles.publish"] || staff.permissions["articles.delete"] || staff.isSuperAdmin;
  const admin = supabaseAdmin();
  let query = admin
    .from("articles")
    .select("id,slug,title,category_id,status,archive_reason,updated_at,created_at,author_id,categories(name,slug)", { count: "exact" })
    .eq("status", "archived")
    .order("updated_at", { ascending: false })
    .range(from, from + limit - 1);

  if (!canSeeAll) query = query.eq("author_id", staff.user.id);
  if (reason === "manual" || reason === "category_deleted") query = query.eq("archive_reason", reason);

  const { data, count, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ articles: data ?? [], page, limit, total: count ?? 0 });
}
