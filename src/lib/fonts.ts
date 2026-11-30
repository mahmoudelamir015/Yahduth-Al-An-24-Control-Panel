import localFont from "next/font/local";

export const tajawal = localFont({
  src: [
    { path: "../assets/fonts/tajawal-400-Iura6YBj_oCad4k1nzSBC45I.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/tajawal-400-Iura6YBj_oCad4k1nzGBCw.woff2", weight: "400", style: "normal" },
    { path: "../assets/fonts/tajawal-500-Iurf6YBj_oCad4k1l8KiHrRpiYlJ.woff2", weight: "500", style: "normal" },
    { path: "../assets/fonts/tajawal-500-Iurf6YBj_oCad4k1l8KiHrFpiQ.woff2", weight: "500", style: "normal" },
    { path: "../assets/fonts/tajawal-700-Iurf6YBj_oCad4k1l4qkHrRpiYlJ.woff2", weight: "700", style: "normal" },
    { path: "../assets/fonts/tajawal-700-Iurf6YBj_oCad4k1l4qkHrFpiQ.woff2", weight: "700", style: "normal" },
    { path: "../assets/fonts/tajawal-800-Iurf6YBj_oCad4k1l5anHrRpiYlJ.woff2", weight: "800", style: "normal" },
    { path: "../assets/fonts/tajawal-800-Iurf6YBj_oCad4k1l5anHrFpiQ.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-tajawal",
  display: "swap",
  fallback: ["Segoe UI", "Tahoma", "sans-serif"],
});