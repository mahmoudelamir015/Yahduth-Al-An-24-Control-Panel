import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { requestOrigin } from "@/lib/redirect";
import { supabaseAdmin } from "@/lib/supabase-server";

/** تحويل مع الاحتفاظ بالكوكيز اللي بيحطها Supabase على نفس الرد. */
function redirectTo(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, requestOrigin(request)), 303);
}

export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const response = redirectTo(request, "/dashboard");

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => [],
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    },
  );

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    const reason = error?.code === "email_not_confirmed" ? "unconfirmed" : error?.code === "invalid_credentials" ? "invalid" : "auth";
    return redirectTo(request, `/login?error=${reason}`);
  }

  const admin = supabaseAdmin();
  const { data: profile } = await admin.from("profiles").select("status, role_id").eq("id", data.user.id).maybeSingle();
  if (!profile || profile.status !== "active" || !profile.role_id) {
    await admin.auth.admin.signOut(data.user.id);
    return redirectTo(request, "/login?error=inactive");
  }

  return response;
}
