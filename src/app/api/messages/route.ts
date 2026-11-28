import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  created_at: string;
}

/**
 * API لوحة التحكم: قراءة رسائل "اتصل بنا" — محمي بصلاحية messages.manage.
 * (صفحة /messages نفسها بتقرأ من السيرفر، والـ API ده للمراجعة/الاستهلاك الخارجي.)
 */
export async function GET() {
  const staff = await requireStaff();
  if (!staff.permissions["messages.manage"]) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const admin = supabaseAdmin();
  const { data, error, count } = await admin
    .from("contact_messages")
    .select("id, name, email, subject, message, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ messages: (data ?? []) as ContactMessage[], total: count ?? 0 });
}
