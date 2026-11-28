import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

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

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const publicPaths = ["/login", "/api/auth/login"];
  if (publicPaths.some((path) => pathname === path || pathname.startsWith("/api/auth/"))) {
    return NextResponse.next();
  }

  const url = resolvedUrl();
  const anonKey = clean(process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"]);
  if (!url || !anonKey) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "?error=config";
    return NextResponse.redirect(loginUrl);
  }

  const response = NextResponse.next();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  let user: Awaited<ReturnType<typeof supabase.auth.getUser>>["data"]["user"] = null;
  try {
    ({ data: { user } } = await supabase.auth.getUser());
  } catch {
    // فشل شبكة أثناء التحقق: لا نطرد المستخدم — الصفحة نفسها تتحقق من الجلسة.
    return response;
  }

  if (!user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.jpg|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
