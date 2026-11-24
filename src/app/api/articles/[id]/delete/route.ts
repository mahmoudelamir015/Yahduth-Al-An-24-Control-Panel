import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

/**
 * POST /api/articles/[id]/delete — حذف نهائي للمقال (صلاحية articles.delete فقط).
 * بيتم حذف الوسائط المربوطة (article_media) الأول؛ صفوف media نفسها بتفضل في المكتبة.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["articles.delete"]) {
    return NextResponse.json({ error: "ليس لديك صلاحية حذف المقالات (articles.delete)" }, { status: 403 });
  }

  const { id } = await params;
  const admin = supabaseAdmin();

  const { data: article } = await admin.from("articles").select("id").eq("id", id).maybeSingle();
  if (!article) return NextResponse.json({ error: "المقال غير موجود" }, { status: 404 });

  // الروابط الوسيطة مش عليها cascade مضمون — نمسحها صراحةً قبل المقال.
  await admin.from("article_media").delete().eq("article_id", id);

  const { error } = await admin.from("articles").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}
