import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";

/**
 * توقيع رفع Cloudinary (Signed Upload).
 * السيرفر يولّد التوقيع فقط — الملف نفسه يُرفع من المتصفح مباشرة إلى Cloudinary.
 */
export async function POST(request: Request) {
  const staff = await requireStaff();

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const canUpload = staff.permissions["media.upload"] || staff.permissions["articles.create"] || staff.permissions["articles.edit"];

  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json({ error: "إعدادات Cloudinary غير مكتملة على السيرفر" }, { status: 500 });
  }
  if (!canUpload) {
    return NextResponse.json({ error: "ليس لديك صلاحية رفع الوسائط (media.upload)" }, { status: 403 });
  }

  let body: { resourceType?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const resourceType = body.resourceType === "video" ? "video" : "image";

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `yahduth-alan/${staff.user.id.slice(0, 8)}`;
  // ترتيب المعاملات أبجدي إجباري: folder ثم timestamp.
  const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`).digest("hex");

  return NextResponse.json({
    cloudName,
    apiKey,
    timestamp,
    folder,
    signature,
    resourceType,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
  });
}
