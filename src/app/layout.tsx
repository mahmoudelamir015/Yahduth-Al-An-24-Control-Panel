import type { Metadata } from "next";
import { tajawal } from "@/lib/fonts";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "لوحة تحكم يحدث الآن 24",
  description: "لوحة إدارة بوابة يحدث الآن 24",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className={tajawal.variable}>
      <body>{children}</body>
    </html>
  );
}
