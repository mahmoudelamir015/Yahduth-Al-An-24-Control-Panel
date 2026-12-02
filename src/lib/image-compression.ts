import imageCompression from "browser-image-compression";

/**
 * ضغط الصورة قبل رفعها لـ Cloudinary — بيقلل الحجم 50-80% بدون تأثر بصري واضح.
 *
 * النتيجة: رفع أسرع + استهلاك أقل لباقة Cloudinary + LCP أفضل على الموقع العام.
 *
 * - maxSizeMB: 2 MB (Cloudinary free tier بيدعم لحد 10MB، بس 2MB كفاية للمحتوى).
 * - maxWidthOrHeight: 1920px (كافية لمحتوى شاشة كاملة على معظم الأجهزة).
 * - useWebWorker: true (الضغط في thread منفصل عشان الـ UI ميتجمّدش).
 * - fileType: image/webp (كل المتصفحات الحديثة بتدعمه، Cloudinary بيحوّله تلقائياً).
 *
 * الاستخدام: في رفع الصور من المحرر + رفع الصورة البارزة من الـ form.
 * ملفات الفيديو بنرجّعها زي ما هي بدون ضغط (الفيديو بياخد مسار مختلف).
 *
 * لو الضغط فشل (صيغة غريبة، خطأ في الذاكرة، إلخ) → نرجّع الملف الأصلي
 * بدون خطأ عشان الـ upload يفشلش بالكامل.
 */
export async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  if (file.type.startsWith("video/")) return file;
  try {
    const compressed = await imageCompression(file, {
      maxSizeMB: 2,
      maxWidthOrHeight: 1920,
      useWebWorker: true,
      fileType: "image/webp",
      initialQuality: 0.82,
    });
    return compressed;
  } catch (error) {
    console.warn("[image-compression] failed, using original:", error);
    return file;
  }
}
