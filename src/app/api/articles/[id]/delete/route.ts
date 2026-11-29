import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["articles.delete"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "ليس لديك صلاحية حذف المقالات (articles.delete)" }, { status: 403 });
  }

  const { id } = await params;
  const admin = supabaseAdmin();
  const { data: article } = await admin
    .from("articles")
    .select("id,title,status,author_id,category_id")
    .eq("id", id)
    .maybeSingle();

  if (!article) return NextResponse.json({ error: "المقال غير موجود" }, { status: 404 });
  if (article.status === "trash") return NextResponse.json({ ok: true, status: "trash" });

  const { error } = await admin
    .from("articles")
    .update({ status: "trash", trashed_by: staff.user.id, trashed_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAudit({
    actor: { id: staff.user.id },
    action: "article.trash",
    targetTable: "articles",
    targetId: id,
    oldData: { status: article.status },
    newData: { status: "trash", trashed_by: staff.user.id },
    request,
  });

  return NextResponse.json({ ok: true, status: "trash" });
}
