import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const { id } = await params;
  const body = await request.json().catch(() => null) as { publish?: boolean } | null;
  const allowed = staff.isSuperAdmin || staff.permissions["articles.edit"] || staff.permissions["articles.publish"] || staff.permissions["articles.delete"];
  if (!allowed) return NextResponse.json({ error: "غير مصرح باسترجاع المقال" }, { status: 403 });

  const admin = supabaseAdmin();
  const { data: article } = await admin.from("articles").select("id,title,status,archive_reason").eq("id", id).maybeSingle();
  if (!article) return NextResponse.json({ error: "المقال غير موجود" }, { status: 404 });
  if (article.status !== "archived") return NextResponse.json({ error: "المقال ليس في الأرشيف" }, { status: 400 });

  const update = {
    status: body?.publish ? "published" : "draft",
    archive_reason: null,
    published_at: body?.publish ? new Date().toISOString() : null,
    trashed_by: null,
    trashed_at: null,
    updated_at: new Date().toISOString(),
  };
  const { error } = await admin.from("articles").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit({ actor: { id: staff.user.id }, action: "article.restore", targetTable: "articles", targetId: id, oldData: { status: "archived", archive_reason: article.archive_reason }, newData: update, request });

  // لو رجعنا منشور، لازم يظهر فوراً.
  if (update.status === "published") {
    const { data: fullRow } = await admin.from("articles").select("slug").eq("id", id).maybeSingle();
    if (fullRow?.slug) {
      await notifyPublicRevalidation({ slug: fullRow.slug as string, tags: ["articles"] });
    }
  }
  return NextResponse.json({ ok: true, status: update.status });
}
