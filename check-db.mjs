// فحص سريع لحالة قاعدة البيانات (قراءة فقط)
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

async function tryQuery(label, fn) {
  try {
    const result = await fn();
    console.log(`[${label}] ok`, JSON.stringify(result).slice(0, 600));
  } catch (error) {
    console.log(`[${label}] error`, error?.message ?? error);
  }
}

for (const table of ["site_settings", "pages", "contact_messages", "articles", "categories", "profiles", "permissions", "site_settings"]) {
  const { count, error } = await admin.from(table).select("*", { count: "exact", head: true });
  console.log(`table ${table}:`, error ? `ERROR ${error.message}` : `rows=${count}`);
}

await tryQuery("site_settings.row", async () => (await admin.from("site_settings").select("*").eq("id", true).maybeSingle()));
await tryQuery("articles.cols", async () => {
  const { data, error } = await admin.from("articles").select("*").limit(1);
  return error ? { error: error.message } : { columns: data?.[0] ? Object.keys(data[0]) : [] };
});
await tryQuery("permissions", async () => (await admin.from("permissions").select("slug")).data?.map((p) => p.slug));
await tryQuery("roles", async () => (await admin.from("roles").select("slug")).data?.map((r) => r.slug));
