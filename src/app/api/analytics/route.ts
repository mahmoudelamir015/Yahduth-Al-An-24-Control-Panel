import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";

/**
 * API لوحة التحكم: إحصائيات اللوحة — محمي بصلاحية analytics.view.
 * نفس الشكل الذي يستهلكه Dashboard (AnalyticsCharts).
 */
export async function GET() {
  const staff = await requireStaff();
  if (!staff.permissions["analytics.view"] && !staff.isSuperAdmin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const admin = supabaseAdmin();
  const { data, error } = await admin.rpc("dashboard_analytics");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ analytics: data ?? null });
}
