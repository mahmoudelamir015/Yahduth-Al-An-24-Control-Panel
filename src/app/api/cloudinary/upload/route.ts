import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";

/**
 * توقيع رفع Cloudinary للوجو الموقع (يحتاج settings.manage).
 * الملف يُرفع من المتصفح مباشرة إلى Cloudinary بالتوقيع — بدون أي سر في الكود.
 */
export async function POST() {
  const staff = await requireStaff();
  if (!staff.permissions["settings.manage"]) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json({ error: "إعدادات Cloudinary غير مكتملة على السيرفر" }, { status: 500 });
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "yahduth-admin";
  // ترتيب المعاملات أبجدي إجباري: folder ثم timestamp.
  const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`).digest("hex");

  return NextResponse.json({
    cloudName,
    apiKey,
    timestamp,
    folder,
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
  });
}
