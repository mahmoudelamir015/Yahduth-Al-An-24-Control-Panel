// هل الصلاحيات (GRANTs) المطلوبة موجودة فعلاً؟ (قراءة فقط)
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

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const headers = {
  apikey: env.SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
};

async function tryQuery(label, fn) {
  try {
    const result = await fn();
    console.log(`[${label}] ok`, JSON.stringify(result).slice(0, 800));
  } catch (error) {
    console.log(`[${label}] error`, error?.message ?? error);
  }
}

const admin = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

for (const table of ["articles", "categories", "pages", "contact_messages", "permissions", "profile"]) {
  const { count, error } = await admin.from(table).select("*", { count: "exact", head: true });
  console.log(`table ${table}:`, error ? `ERROR ${error.message}` : `rows=${count}`);
}

await tryQuery("permissions.rows", async () => {
  const { data, error } = await admin.from("permissions").select("slug");
  return error ? { error: error.message } : data;
});

await tryQuery("roles.exists", async () => {
  const { data, error } = await admin.rpc("has_permission", { p_user_id: "00000000-0000-0000-0000-000000000000", p_permission_slug: "settings.manage" });
  return error ? { error: error.message } : data;
});

const sql = `
select
  c.relname as table_name,
  has_table_privilege('anon', c.oid, 'SELECT') as anon_select,
  has_table_privilege('authenticated', c.oid, 'SELECT') as auth_select,
  has_table_privilege('authenticated', c.oid, 'INSERT') as auth_insert,
  has_table_privilege('authenticated', c.oid, 'UPDATE') as auth_update,
  has_table_privilege('authenticated', c.oid, 'DELETE') as auth_delete,
  has_table_privilege('service_role', c.oid, 'SELECT') as svc_select,
  has_table_privilege('service_role', c.oid, 'INSERT') as svc_insert,
  has_table_privilege('service_role', c.oid, 'UPDATE') as svc_update,
  has_table_privilege('service_role', c.oid, 'DELETE') as svc_delete
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;
`.trim();

const pageSize = 1000;
for (const query of [sql]) {
  const response = await fetch(`${url}/rest/v1/rpc/exec_sql`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  console.log("exec_sql rpc status", response.status, (await response.text()).slice(0, 300));
}
console.log("pageSize", pageSize);
