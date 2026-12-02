import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";

export async function GET() {
  const staff = await requireStaff();
  if (!staff.permissions["categories.manage"] && !staff.permissions["categories.create"] && !staff.permissions["categories.edit"] && !staff.permissions["categories.delete"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح بإدارة الأقسام" }, { status: 403 });
  }

  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from("categories")
    .select("id,slug,name,description,sort_order,is_active,deleted_at,created_at,updated_at")
    .is("deleted_at", null)
    .order("sort_order", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ categories: data ?? [] });
}

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["categories.manage"] && !staff.permissions["categories.create"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح بإدارة الأقسام" }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as { name?: string; slug?: string; description?: string; sortOrder?: number; isActive?: boolean } | null;
  const name = body?.name?.trim() ?? "";
  const slug = body?.slug?.trim().toLowerCase() ?? "";
  if (!name || !slug) return NextResponse.json({ error: "الاسم والرابط مطلوبان" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from("categories")
    .insert({ name, slug, description: body?.description?.trim() || null, sort_order: body?.sortOrder ?? 0, is_active: body?.isActive ?? true })
    .select("id,name,slug,description,sort_order,is_active")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({ actor: { id: staff.user.id }, action: "category.create", targetTable: "categories", targetId: data.id, newData: data, request });
  // إنشاء قسم: الـ nav ومشاهدات الصفحة الرئيسية ممكن تحتاج تحديث لو في قسم ظاهر في الـ nav.
  await notifyPublicRevalidation({ paths: ["/"], tags: ["articles", "categories"] });
  return NextResponse.json({ category: data }, { status: 201 });
}
