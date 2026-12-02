import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

/**
 * GET /api/sidebar-counts
 *
 * يجمع عدادات الـ sidebar مرة واحدة (parallel queries) عشان الـ nav يعرض
 * "التعليقات 12"، "مسودة 5"… إلخ.
 *
 * - بنستخدم count: "exact" + head: true عشان PostgREST يرجّع count فقط بدون rows.
 * - بنفلتر بالـ permission: لو المستخدم مش شايف التعليقات، مانجيبش الـ count بتاعها.
 *
 * الاستجابة: { counts: { articles: number, drafts: number, comments: number, archived: number, newsletter: number, media: number, messages: number, trash: number } }
 *
 * ملاحظة: Route handler بيمشي على Node runtime (Edge مفيش supabaseAdmin)، والـ
 * data بيتحدّث لما المستخدم يعمل refresh للـ sidebar.
 */
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const staff = await requireStaff();
  const admin = supabaseAdmin();

  // بنبني قائمة الـ queries اللي محتاجينها بناءً على صلاحيات المستخدم.
  // الـ "and" في الـ Promise.all بيرمي الـ queries اللي مش محتاجينها — كل query
  // بترجع { count } أو { data: [] } لو معندناش صلاحية.
  const safe = (result: unknown): number => {
    if (!result || typeof result !== "object") return 0;
    const r = result as { count?: number | null; data?: unknown };
    if (typeof r.count === "number") return r.count;
    if (Array.isArray(r.data)) return r.data.length;
    return 0;
  };

  // بنجمّع الـ queries كـ Promises مباشرة: بنلفّ builder بـ Promise.resolve()
  // لأن PostgrestFilterBuilder thenable (فيه .then()) — الـ await بيشتغل عليه.
  // بنخزنها كـ Promise<unknown> عشان الـ typing مرن ومش محتاجين details غير الـ count.
  type Thenable = { then: <T>(onFulfilled: (value: unknown) => T | PromiseLike<T>) => PromiseLike<T> };
  const wrap = <T extends Thenable>(q: T): Promise<unknown> => Promise.resolve(q as unknown as Promise<unknown>);
  const queries: Record<string, Promise<unknown>> = {};

  // المقالات (drafts و published و archived) — مرئية حسب الصلاحية.
  const canSeeAll =
    staff.permissions["articles.edit"] ||
    staff.permissions["articles.publish"] ||
    staff.permissions["articles.delete"] ||
    staff.permissions["articles.create"];

  if (canSeeAll) {
    queries.drafts = wrap(admin.from("articles").select("id", { count: "exact", head: true }).eq("status", "draft"));
    queries.published = wrap(admin.from("articles").select("id", { count: "exact", head: true }).eq("status", "published"));
    queries.archived = wrap(admin.from("articles").select("id", { count: "exact", head: true }).eq("status", "archived"));
  } else {
    queries.drafts = wrap(admin.from("articles").select("id", { count: "exact", head: true }).eq("status", "draft").eq("author_id", staff.user.id));
    queries.published = wrap(admin.from("articles").select("id", { count: "exact", head: true }).eq("status", "published").eq("author_id", staff.user.id));
  }

  // التعليقات في المراجعة (pending).
  if (staff.permissions["comments.moderate"]) {
    queries.commentsPending = wrap(admin.from("comments").select("id", { count: "exact", head: true }).eq("status", "pending"));
  }

  // النشرة البريدية (عدد المشتركين النشطين).
  if (staff.permissions["newsletter.view"]) {
    queries.newsletter = wrap(admin.from("newsletter_subscribers").select("id", { count: "exact", head: true }).eq("status", "subscribed"));
  }

  // الوسائط.
  if (staff.permissions["media.upload"] || staff.permissions["media.delete"]) {
    queries.media = wrap(admin.from("media").select("id", { count: "exact", head: true }));
  }

  // رسائل اتصل بنا (غير مقروءة فقط).
  if (staff.permissions["messages.manage"]) {
    queries.messages = wrap(admin.from("contact_messages").select("id", { count: "exact", head: true }).eq("is_read", false));
  }

  // سلة المحذوفات (للمدير العام فقط).
  if (staff.isSuperAdmin || staff.permissions["trash.view"]) {
    queries.trash = wrap(admin.from("articles").select("id", { count: "exact", head: true }).eq("status", "trash"));
  }

  // كل الـ queries في نفس الوقت (parallel).
  const entries = Object.entries(queries);
  const results = await Promise.all(entries.map(async ([key, query]) => [key, await query] as const));

  const counts: Record<string, number> = {};
  for (const [key, result] of results) {
    counts[key] = safe(result);
  }

  return NextResponse.json({ counts });
}
