/**
 * بناء أصل الموقع للتحويلات (redirects) في مسارات الـ API.
 *
 * `request.url` جوّه Next قد يكون `http://0.0.0.0:3001/...` (عنوان الربط)، وده
 * عنوان غير صالح للمتصفح → ERR_ADDRESS_INVALID. فبنأخذ الأصل من المتصفح نفسه:
 *   Origin (POST) ← Referer ← X-Forwarded-* ← Host ← ثم آخر حل: request.url.
 */
export function requestOrigin(request: Request): string {
  const origin = request.headers.get("origin");
  if (origin && /^https?:\/\//.test(origin)) return origin;

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).origin;
    } catch {
      // تجاهل referer غير صالح
    }
  }

  const forwardedHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (forwardedHost && !forwardedHost.startsWith("0.0.0.0")) {
    const proto = request.headers.get("x-forwarded-proto") ?? "http";
    return `${proto}://${forwardedHost}`;
  }

  const url = new URL(request.url);
  if (url.hostname === "0.0.0.0" || url.hostname === "::" || url.hostname === "[::]") {
    return `${url.protocol}//localhost${url.port ? `:${url.port}` : ""}`;
  }
  return url.origin;
}

/** تحويل آمن إلى مسار داخلي في نفس الأصل الذي طلب منه المتصفح. */
export function redirectTo(request: Request, path: string, status = 303): Response {
  return new Response(null, {
    status,
    headers: { Location: new URL(path, requestOrigin(request)).toString() },
  });
}
