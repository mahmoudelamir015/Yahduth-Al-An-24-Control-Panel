import { NextResponse } from "next/server";
import { networkErrorCode, supabaseEnv } from "@/lib/supabase-config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * تشخيص خدمة الدخول (بدون كشف أي مفتاح):
 *  - الـ host المستخدم فعلياً وهل الـ URL مكتوب صح.
 *  - DNS lookup + طلب حقيقي على /auth/v1/settings بمفتاح anon.
 *  - محاولة signInWithPassword ببيانات عشوائية: أي رد غير ENOTFOUND/timeout
 *    معناه أن الاتصال بالمشروع سليم (invalid_credentials = كل حاجة تمام).
 */
export async function GET() {
  const host = supabaseEnv.url ? new URL(supabaseEnv.url).host : null;

  let dns: Record<string, unknown> = { ok: false, reason: "no_url" };
  if (host) {
    try {
      const { promises: dnsPromises } = await import("node:dns");
      const addresses = await dnsPromises.lookup(host, { all: true });
      dns = { ok: true, addresses: addresses.map((entry) => (entry.family === 6 ? "v6:" : "v4:") + entry.address) };
    } catch (error) {
      const cause = (error as Error & { cause?: { code?: string } }).cause;
      dns = { ok: false, code: cause?.code ?? null, message: error instanceof Error ? error.message : String(error) };
    }
  }

  let settings: Record<string, unknown> = { ok: false };
  if (supabaseEnv.url && supabaseEnv.anonKey) {
    try {
      const response = await fetch(supabaseEnv.url + "/auth/v1/settings", {
        headers: { apikey: supabaseEnv.anonKey, Authorization: "Bearer " + supabaseEnv.anonKey },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      settings = { ok: response.ok, status: response.status, body: (await response.text()).slice(0, 200) };
    } catch (error) {
      settings = { ok: false, code: networkErrorCode(error), message: error instanceof Error ? error.message : String(error) };
    }
  }

  let signIn: Record<string, unknown> = { ok: false, reason: "no_config" };
  if (supabaseEnv.url && supabaseEnv.anonKey) {
    try {
      const response = await fetch(supabaseEnv.url + "/auth/v1/token?grant_type=password", {
        method: "POST",
        headers: { apikey: supabaseEnv.anonKey, Authorization: "Bearer " + supabaseEnv.anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ email: "diagnose-probe@example.com", password: "not-a-real-password" }),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await response.json().catch(() => ({}))) as { error_code?: string; msg?: string };
      signIn = {
        ok: response.status === 400 && body.error_code === "invalid_credentials",
        status: response.status,
        errorCode: body.error_code ?? null,
        message: body.msg ?? null,
        verdict: response.status === 400 ? "auth_service_reachable" : "unexpected_status",
      };
    } catch (error) {
      signIn = { ok: false, code: networkErrorCode(error), message: error instanceof Error ? error.message : String(error) };
    }
  }

  return NextResponse.json({
    ok: Boolean(settings.ok && signIn.ok),
    host,
    url: {
      present: supabaseEnv.rawUrlPresent,
      corrected: supabaseEnv.refMismatch ? { from: supabaseEnv.urlRef, to: supabaseEnv.correctedRef } : null,
    },
    keys: {
      anonPresent: supabaseEnv.anonKeyPresent,
      serviceRolePresent: Boolean(supabaseEnv.serviceRoleKey),
      anonEqualsServiceRole: Boolean(supabaseEnv.serviceRoleKey && supabaseEnv.serviceRoleKey === supabaseEnv.anonKey),
    },
    dns,
    authSettings: settings,
    signInProbe: signIn,
    serverNow: new Date().toISOString(),
  });
}
