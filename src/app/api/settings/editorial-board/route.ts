import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { logAudit } from "@/lib/audit";
import { notifyPublicRevalidation } from "@/lib/revalidate";

/**
 * هيئة التحرير — تُحفظ في site_settings.editorial_board كـ JSONB.
 *
 * ليه JSONB مش جدول؟ لأن هيئة التحرير محتوى صغير بيتغيّر نادراً، والحفظ في
 * صف واحد بيخلي التعديل atomic ومحتاجش migration لكل تعديل.
 *
 * الصلاحية: settings.manage — والتحقق هنا على السيرفر مش في الواجهة بس.
 */

export interface EditorialMember {
  id: string;
  name: string;
  position: string;
  bio: string;
}

const MAX_MEMBERS = 20;
const MAX_NAME = 80;
const MAX_POSITION = 80;
const MAX_BIO = 300;

function parseMembers(raw: unknown): EditorialMember[] | null {
  if (!Array.isArray(raw)) return null;
  const members: EditorialMember[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    const position = typeof row.position === "string" ? row.position.trim() : "";
    if (!name || !position) return null;
    if (name.length > MAX_NAME || position.length > MAX_POSITION) return null;
    const bio = typeof row.bio === "string" ? row.bio.trim().slice(0, MAX_BIO) : "";
    const id = typeof row.id === "string" && row.id.trim().length > 0 ? row.id.trim() : randomUUID();
    members.push({ id, name, position, bio });
  }
  return members;
}

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!staff.permissions["settings.manage"]) {
    return NextResponse.json({ error: "غير مصرح بتعديل هيئة التحرير" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as { members?: unknown } | null;
  const members = parseMembers(body?.members);
  if (!members) {
    return NextResponse.json({ error: "بيانات غير صالحة: الاسم والوظيفة مطلوبان لكل عضو." }, { status: 400 });
  }
  if (members.length > MAX_MEMBERS) {
    return NextResponse.json({ error: `الحد الأقصى ${MAX_MEMBERS} عضو.` }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: previous } = await admin.from("site_settings").select("editorial_board").eq("id", true).maybeSingle();

  const { error } = await admin
    .from("site_settings")
    .upsert({ id: true, editorial_board: members, updated_at: new Date().toISOString() });

  if (error) {
    // 42703 = العمود مش موجود (migration 0031 لسه متطبقتش على القاعدة).
    const message =
      error.code === "42703"
        ? "عمود editorial_board مش موجود في قاعدة البيانات — محتاج migration 0031."
        : error.message;
    return NextResponse.json({ error: message }, { status: 400 });
  }

  await logAudit({
    actor: { id: staff.user.id },
    action: "settings.editorial_board.update",
    targetTable: "site_settings",
    targetId: "true",
    oldData: { editorial_board: previous?.editorial_board ?? null },
    newData: { members: members.length },
    request,
  });

  await notifyPublicRevalidation({ paths: ["/"], tags: ["articles"] });

  return NextResponse.json({ ok: true, members });
}
