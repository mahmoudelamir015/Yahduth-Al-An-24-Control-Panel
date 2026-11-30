import { NextResponse } from "next/server";
import { requestOrigin } from "@/lib/redirect";
import { supabaseEnv } from "@/lib/supabase-config";

/**
 * تسجيل الخروج.
 *
 * كان بيحاول يمسح كوكيز باسمين ثابتين (sb-access-token / sb-refresh-token) وهما
 * مش الأسماء اللي @supabase/ssr بيكتبها فعلاً (اسمها `sb-<ref>-auth-token`
 * وأحياناً متقسمة على chunks `sb-<ref>-auth-token.0`...)، فالجلسة كانت باقية
 * والـ redirect بيرجع المستخدم للداشبورد فوراً.
 *
 * الحل: نمسح كل كوكيز الـ Supabase الحقيقية من الطلب نفسه، ونمسح معاها أي كوكيز
 * قديمة، ونعمل redirect بـ 303 لـ /login.
 */
export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/login", requestOrigin(request)), 303);
  const projectRef = (supabaseEnv.url.match(/^https?:\/\/([^.]+)\./) ?? [])[1] ?? "";

  const incoming = request.headers.get("cookie") ?? "";
  const names = new Set<string>(["sb-access-token", "sb-refresh-token"]);
  for (const pair of incoming.split(";")) {
    const name = pair.split("=")[0]?.trim();
    if (!name) continue;
    if (name.startsWith("sb-") || (projectRef && name.startsWith(`sb-${projectRef}-`))) names.add(name);
  }

  for (const name of names) {
    response.cookies.set(name, "", { maxAge: 0, path: "/" });
  }

  return response;
}
