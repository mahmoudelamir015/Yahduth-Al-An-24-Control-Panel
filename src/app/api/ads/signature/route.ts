import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { canManageAds } from "@/lib/ads-admin";

/**
 * توقيع رفع Cloudinary للإعلانات.
 *
 * الملف نفسه بيترفع من المتصفح مباشرة لـ Cloudinary (عشان الفيديو أكبر من
 * حدود الـ serverless)، والتوقيع بيتولد هنا — الـ API Secret عمرو ما يوصل
 * للمتصفح. التوقيع صالح لثانية واحدة بس (timestamp) ومربوط بالمجلد.
 */

const FOLDER = "yahduth-admin/ads";

export async function POST(request: Request) {
  const staff = await requireStaff();
  if (!canManageAds(staff)) {
    return NextResponse.json({ error: "غير مصرح بإدارة الإعلانات" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as { resourceType?: unknown } | null;
  const resourceType = body?.resourceType === "video" ? "video" : body?.resourceType === "image" ? "image" : null;
  if (!resourceType) return NextResponse.json({ error: "نوع الملف غير مدعوم" }, { status: 400 });

  const cloudName = process.env["CLOUDINARY_CLOUD_NAME"];
  const apiKey = process.env["CLOUDINARY_API_KEY"];
  const apiSecret = process.env["CLOUDINARY_API_SECRET"];
  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json({ error: "إعدادات Cloudinary غير مكتملة على السيرفر" }, { status: 503 });
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash("sha1").update(`folder=${FOLDER}&timestamp=${timestamp}${apiSecret}`).digest("hex");

  return NextResponse.json({ cloudName, apiKey, timestamp, folder: FOLDER, signature, resourceType });
}
