// فحص سريع لإعداد «نبض اليوم» بعد تشغيل migration 0035 (قراءة فقط).
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const envText = readFileSync(new URL("./.env.local", import.meta.url), "utf8");
const env = Object.fromEntries(
  envText
    .split(/\r?\n/)
    .filter((line) => line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
    }),
);

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

let failed = false;

const column = await admin.from("site_settings").select("nabd").eq("id", true).maybeSingle();
if (column.error) {
  failed = true;
  console.log("FAILED - عمود site_settings.nabd مش موجود:", column.error.message);
} else {
  console.log("OK - عمود site_settings.nabd موجود، والقيمة الحالية:", JSON.stringify(column.data?.nabd ?? null));
}

const permission = await admin.from("permissions").select("slug, description").eq("slug", "settings.nabd").maybeSingle();
if (permission.error || !permission.data) {
  failed = true;
  console.log("FAILED - صلاحية settings.nabd مش موجودة:", permission.error?.message ?? "مفيش صف");
} else {
  console.log("OK - صلاحية settings.nabd موجودة:", permission.data.description);
}

if (failed) {
  console.log("\nمش جاهز: شغّل محتوى supabase/migrations/0035_nabd_admin.sql في Supabase SQL Editor وبعدين عيد الأمر.");
  process.exit(1);
}
console.log("\nSUCCESS - إعدادات نبض اليوم جاهزة للتحكم من اللوحة.");
