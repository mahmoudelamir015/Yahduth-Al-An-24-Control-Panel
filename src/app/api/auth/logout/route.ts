import { NextResponse } from "next/server";

/**
 * تسجيل الخروج.
 *
 * كان بيحاول يمسح كوكيز باسمين ثابتين (sb-access-token / sb-refresh-token) وهما
 * مش الأسماء اللي @supabase/ssr بيكتبها فعلاً (اسمها `sb-<ref>-auth-token`
 * وأحياناً متقسمة على chunks `sb-<ref>-auth-token.0`...)، فالجلسة كانت باقية
 * والـ redirect بيرجع المستخدم للداشبورد فوراً.
 *
 * الحل: نمسح كل كوكيز الـ Supabase الحقيقية من الطلب نفسه، ونمسح معاها أي كوكيز
 * قديمة. الـ API بيرجع JSON مباشر عشان المتصفح يقدر يتأكد من نجاح المسح قبل
 * ما ينتقل لصفحة الدخول.
 */
export async function POST(request: Request) {
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });

  const incoming = request.headers.get("cookie") ?? "";
  const names = new Set<string>(["sb-access-token", "sb-refresh-token"]);
  for (const pair of incoming.split(";")) {
    const name = pair.split("=")[0]?.trim();
    if (!name) continue;
    if (name.startsWith("sb-")) names.add(name);
  }

  for (const name of names) {
    response.cookies.set(name, "", { expires: new Date(0), maxAge: 0, path: "/" });
  }

  return response;
}
