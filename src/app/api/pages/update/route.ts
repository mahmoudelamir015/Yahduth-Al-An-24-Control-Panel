import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { redirectTo } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";
import { sanitizeHtmlContent } from "@/lib/sanitize";
import { logAudit } from "@/lib/audit";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface PageRow {
  id: string;
  slug: string;
  title: string;
  content: string | null;
  is_published: boolean;
  updated_at: string;
}

/** محرر الصفحات: صفحة واحدة بسيطة (HTML + JS خفيف) للتبديل والتعديل والحفظ. */
export async function GET(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["pages.manage"] && !staff.isSuperAdmin) {
    return redirectTo(request, "/dashboard");
  }

  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from("pages")
    .select("id, slug, title, content, is_published, updated_at")
    .order("slug", { ascending: true });

  const template = readFileSync(join(process.cwd(), "src", "lib", "pages-editor.html"), "utf8");

  if (error) {
    const html = template.replace(
      "{{PAGES_JSON}}",
      "[]",
    ).replace(
      "لا توجد صفحات. أضف صفاً في جدول pages أولاً.",
      `تعذر قراءة جدول pages: ${error.message} — شغّل 0008_pages.sql في Supabase أولاً.`,
    );
    return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }

  const pages = ((data ?? []) as PageRow[]).map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    content: sanitizeHtmlContent(row.content ?? ""),
    is_published: row.is_published,
    updated_at: row.updated_at,
  }));

  const html = template.replace("{{PAGES_JSON}}", JSON.stringify(pages).replace(/</g, "\\u003c"));
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

/** حفظ تعديل صفحة (العنوان، المحتوى، الإظهار/الإخفاء). */
export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["pages.manage"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const form = await request.formData();
  const id = String(form.get("id") ?? "").trim();
  const title = String(form.get("title") ?? "").trim();
  const slug = String(form.get("slug") ?? "").trim();
  const content = sanitizeHtmlContent(String(form.get("content") ?? ""));
  const isPublished = form.get("isPublished") === "on";

  if (!id) return NextResponse.json({ error: "معرّف الصفحة مطلوب" }, { status: 400 });
  if (!title) return NextResponse.json({ error: "العنوان مطلوب" }, { status: 400 });
  if (!SLUG_PATTERN.test(slug)) {
    return NextResponse.json({ error: "اسم الصفحة لازم يكون حروف إنجليزية صغيرة وأرقام وشرطات فقط" }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: previous } = await admin.from("pages").select("title,slug,is_published").eq("id", id).maybeSingle();
  if (!previous) return NextResponse.json({ error: "الصفحة غير موجودة" }, { status: 404 });
  if (previous.is_published !== isPublished && !staff.permissions["pages.publish"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "ليس لديك صلاحية إظهار أو إخفاء الصفحات" }, { status: 403 });
  }
  const { data, error } = await admin
    .from("pages")
    .update({ title, slug, content, is_published: isPublished })
    .eq("id", id)
    .select("slug")
    .maybeSingle();

  if (error) {
    const message = error.code === "23505" ? "اسم الصفحة مستخدم بالفعل" : error.message;
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (!data) return NextResponse.json({ error: "الصفحة غير موجودة" }, { status: 404 });

  await logAudit({
    actor: { id: staff.user.id },
    action: "page.update",
    targetTable: "pages",
    targetId: id,
    oldData: previous,
    newData: { title, slug: data.slug, is_published: isPublished },
    request,
  });

  return redirectTo(request, `/api/pages/update?slug=${encodeURIComponent(data.slug)}&saved=1`);
}
