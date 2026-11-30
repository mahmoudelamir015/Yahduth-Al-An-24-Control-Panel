import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET() {
  const staff = await requireStaff();
  if (!staff.permissions["newsletter.view"]) return NextResponse.json({ error: "غير مصرح" }, { status: 403 });

  const admin = supabaseAdmin();
  const pageSize = 1000;
  const rows: { email: string; status: string; subscribed_at: string }[] = [];
  for (let from = 0; from < 100_000; from += pageSize) {
    const { data, error } = await admin.from("newsletter_subscribers").select("email,status,subscribed_at").order("subscribed_at", { ascending: false }).range(from, from + pageSize - 1);
    if (error) return NextResponse.json({ error: "تعذر تجهيز ملف التصدير." }, { status: 500 });
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }

  const lines = ["email,status,subscribed_at", ...rows.map((row) => [row.email, row.status, row.subscribed_at].map((value) => csvCell(String(value))).join(","))];
  return new NextResponse(`\uFEFF${lines.join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="newsletter-subscribers.csv"',
      "Cache-Control": "no-store",
    },
  });
}