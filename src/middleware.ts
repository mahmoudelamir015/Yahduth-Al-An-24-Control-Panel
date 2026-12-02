import { NextResponse, type NextRequest } from "next/server";

/** نفس تنظيف/تصحيح القيم المستخدمة في باقي اللوحة (middleware يعمل على Edge). */
function clean(value: string | undefined): string {
  return (value ?? "").replace(/^[\s"'\x60]+|[\s"'\x60]+$/g, "").trim();
}

function normalizeUrl(raw: string): string {
  if (!raw) return "";
  try {
    return new URL(raw.includes("://") ? raw : "https://" + raw).origin;
  } catch {
    return "";
  }
}

const KNOWN_PROJECT_REF = "nlkfsychshqumedoeapa";

function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table: number[][] = Array.from({ length: rows }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j < cols; j += 1) table[0]![j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      table[i]![j] = Math.min(table[i - 1]![j]! + 1, table[i]![j - 1]! + 1, table[i - 1]![j - 1]! + cost);
    }
  }
  return table[rows - 1]![cols - 1]!;
}

function resolvedUrl(): string {
  const normalized = normalizeUrl(clean(process.env["NEXT_PUBLIC_SUPABASE_URL"]));
  if (!normalized) return "";
  const ref = new URL(normalized).hostname.split(".")[0] ?? "";
  if (ref && ref !== KNOWN_PROJECT_REF && editDistance(ref, KNOWN_PROJECT_REF) <= 2) {
    return `https://${KNOWN_PROJECT_REF}.supabase.co`;
  }
  return normalized;
}

/**
 * أسماء الـ cookies اللي Supabase Auth JS بتخزن فيها الجلسة.
 *
 * Supabase auth-js (الإصدار 2.x) بيخزن access_token + refresh_token في cookies
 * باسم `<project-ref>-auth-token` (الـ chunked JSON). الـ storageKey الافتراضي
 * هو الـ project ref. ولتجنب الاعتماد على اسم الـ cookie الدقيق (ممكن يتغير
 * بين الإصدارات أو لو الـ user غيّره)، بنمسح أي cookie اسمها ينتهي بـ
 * `-auth-token` أو يبدأ بـ `sb-` وبيدوّن session.
 *
 * بنقرا الـ cookies من الـ request مباشرة ونعمل base64-decode للـ JWT local
 * (مش بنعمل round-trip لـ Supabase) — ده بيوفّر ~100-300ms في كل request.
 */
function collectSessionCookies(request: NextRequest): string[] {
  const candidates: string[] = [];
  for (const cookie of request.cookies.getAll()) {
    const name = cookie.name;
    if (!name) continue;
    if (name === "sb-access-token" || name === "sb-refresh-token") candidates.push(name);
    else if (name.endsWith("-auth-token") || name.startsWith("sb-")) candidates.push(name);
  }
  return candidates;
}

/**
 * فك تشفير قيمة cookie مكتوبة بصيغة base64- المرافقة لـ Supabase auth-js.
 * الـ prefix `base64-` متعارف عليه في supabase-js chunked cookies.
 */
function decodeChunkedCookieValue(raw: string): string {
  const prefix = "base64-";
  if (!raw.startsWith(prefix)) return raw;
  try {
    const base64 = raw.slice(prefix.length).replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    // atob متاح في Edge runtime.
    return atob(padded);
  } catch {
    return "";
  }
}

/**
 * يفك تشفير JWT (base64url) ويُرجع الـ payload أو null لو الـ token تالف.
 * لا يوقّع ولا يتحقق من التوقيع — التحقق الفعلي بيتم في server routes عن طريق
 * supabase.auth.getUser() لما يتطلب الأمر تأكيد الجلسة (مثلاً عند تعديل بيانات).
 * الـ middleware محتاج فقط أن يتأكد إن الـ cookie موجود والـ token شكله صالح
 * وغير منتهي.
 */
interface JwtPayload {
  exp?: number;
  sub?: string;
  role?: string;
  email?: string;
}
function decodeJwt(token: string): JwtPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = parts[1] ?? "";
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}

interface SessionCheck {
  /** هل في جلسة تبدو صالحة (JWT decoded + not expired). */
  valid: boolean;
  /** user id من الـ JWT، أو null. */
  userId: string | null;
}

/**
 * فحص سريع للـ session عن طريق الـ cookies فقط — لا network calls.
 *
 * - في Supabase auth-js الحديث (sb_publishable_*) الـ token ممكن يكون opaque
 *   (base64url لا يبدأ بـ `eyJ`). الـ opaque tokens بنقبلها كجلسة صالحة هنا
 *   ونترك التحقق الفعلي لـ server route handlers اللي بتستخدم getUser().
 *   الفكرة: نمنع redirect لـ /login لما الـ cookie موجود وفعّال حتى لو الـ JWT
 *   مش معروف الشكل بالظبط.
 * - لو الـ token JWT كلاسيكي (يبدأ بـ eyJ): بنفك الـ payload محلياً ونتحقق
 *   من exp. لو منتهي → invalid.
 */
function checkLocalSession(request: NextRequest): SessionCheck {
  const cookieNames = collectSessionCookies(request);
  for (const name of cookieNames) {
    const raw = request.cookies.get(name)?.value ?? "";
    if (!raw) continue;

    // Supabase chunked: القيمة base64-<base64(JSON)>
    const decoded = decodeChunkedCookieValue(raw);
    if (!decoded) continue;

    let accessToken: string | null = null;
    let refreshToken: string | null = null;
    if (decoded.startsWith("{")) {
      try {
        const parsed = JSON.parse(decoded) as {
          access_token?: string;
          refresh_token?: string;
        };
        accessToken = typeof parsed.access_token === "string" ? parsed.access_token : null;
        refreshToken = typeof parsed.refresh_token === "string" ? parsed.refresh_token : null;
      } catch {
        // cookie تالف → نتجاهله ونجرّب الـ cookie اللي بعده.
        continue;
      }
    } else {
      // cookie بسيط — نعتبره access_token لو شكله JWT.
      accessToken = decoded;
    }

    // لو عندنا access_token: لو JWT بنفكه ونتحقق من exp.
    if (accessToken && accessToken.startsWith("eyJ")) {
      const payload = decodeJwt(accessToken);
      if (!payload) continue;
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (typeof payload.exp === "number" && payload.exp < nowSeconds) {
        // access_token منتهي — لو عندنا refresh_token نعتبره صالح مؤقتاً.
        if (refreshToken) return { valid: true, userId: payload.sub ?? null };
        continue;
      }
      return { valid: true, userId: payload.sub ?? null };
    }

    // access_token مش JWT (opaque / sb_publishable_*) — لو عندنا refresh_token
    // أو الـ cookie شكله مقبول، نعتبره جلسة فعّالة لـ middleware-level checks.
    if (accessToken || refreshToken) return { valid: true, userId: null };
  }
  return { valid: false, userId: null };
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const publicPaths = ["/login", "/api/auth/login"];
  if (publicPaths.some((path) => pathname === path || pathname.startsWith("/api/auth/"))) {
    return NextResponse.next();
  }

  // فحص سريع للـ config: لو الـ env ناقص → رجوع لـ login مع error.
  const url = resolvedUrl();
  const anonKey = clean(process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"]);
  if (!url || !anonKey) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "?error=config";
    return NextResponse.redirect(loginUrl);
  }

  // ✅ فحص local للجلسة بدون round-trip لـ Supabase.
  // ده بيوفّر ~100-300ms في كل request للوحة التحكم.
  // التحقق الفعلي من الصلاحيات بيتم في server route handlers (requireStaff).
  const session = checkLocalSession(request);
  if (!session.valid) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return NextResponse.redirect(loginUrl);
  }

  // بنمرّر الـ user id للـ server routes في header (اختياري — بيسهّل debug).
  const response = NextResponse.next();
  if (session.userId) {
    response.headers.set("x-mw-user-id", session.userId);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.jpg|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
