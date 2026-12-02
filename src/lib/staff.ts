import { supabaseAdmin } from "./supabase-server";
import { ALL_PERMISSIONS, effectivePermissions } from "./permissions";

export interface RoleRow {
  id: string;
  name: string;
  slug: string;
}

export interface PermissionRow {
  id: string;
  slug: string;
  description: string | null;
}

export interface StaffRow {
  id: string;
  email: string;
  full_name: string | null;
  /** رقم الموبايل بصيغة E.164 (migration 0032) — أساس الدخول بالرقم. */
  phone: string | null;
  status: string;
  role_id: string | null;
  created_at: string;
  roles: { name: string; slug: string } | null;
}

/** كل الأدوار، مع ترتيب النظامية أولاً. */
export async function listRoles(): Promise<RoleRow[]> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("roles").select("id, slug, name");
  const order = ["super_admin", "editor", "author", "moderator"];
  return ((data ?? []) as RoleRow[]).sort((a, b) => {
    const ai = order.indexOf(a.slug);
    const bi = order.indexOf(b.slug);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
}

/** كل الصلاحيات من جدول permissions، مرتّبة بنفس ترتيب المجموعات في الواجهة. */
export async function listPermissions(): Promise<PermissionRow[]> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("permissions").select("id, slug, description");
  const rows = (data ?? []) as PermissionRow[];
  const order = ALL_PERMISSIONS.map((item) => item.slug);
  return rows.sort((a, b) => {
    const ai = order.indexOf(a.slug);
    const bi = order.indexOf(b.slug);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
}

/** صلاحيات كل دور: Record<role_id, permission slug[]> */
export async function rolePermissionMap(): Promise<Record<string, string[]>> {
  const admin = supabaseAdmin();
  const [{ data: links }, { data: perms }] = await Promise.all([
    admin.from("role_permissions").select("role_id, permission_id"),
    admin.from("permissions").select("id, slug"),
  ]);
  const slugById = new Map(((perms ?? []) as PermissionRow[]).map((p) => [p.id, p.slug]));
  const map: Record<string, string[]> = {};
  for (const link of (links ?? []) as { role_id: string; permission_id: string }[]) {
    const slug = slugById.get(link.permission_id);
    if (!slug) continue;
    (map[link.role_id] ??= []).push(slug);
  }
  return map;
}

/** الـ overrides المخزنة لمستخدم: Record<permission slug, granted> */
export async function userOverrideMap(userId: string): Promise<Record<string, boolean>> {
  const admin = supabaseAdmin();
  const [{ data: rows }, { data: perms }] = await Promise.all([
    admin.from("user_permissions").select("permission_id, granted").eq("user_id", userId),
    admin.from("permissions").select("id, slug"),
  ]);
  const slugById = new Map(((perms ?? []) as PermissionRow[]).map((p) => [p.id, p.slug]));
  const map: Record<string, boolean> = {};
  for (const row of (rows ?? []) as { permission_id: string; granted: boolean }[]) {
    const slug = slugById.get(row.permission_id);
    if (slug) map[slug] = row.granted;
  }
  return map;
}

export async function listStaff(): Promise<StaffRow[]> {
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from("profiles")
    .select("id, email, full_name, phone, status, role_id, created_at, roles(name, slug)")
    .order("created_at", { ascending: true });
  if (error) return [];
  return (data ?? []) as unknown as StaffRow[];
}

export async function getStaffRow(userId: string): Promise<StaffRow | null> {
  const admin = supabaseAdmin();
  const { data } = await admin
    .from("profiles")
    .select("id, email, full_name, phone, status, role_id, created_at, roles(name, slug)")
    .eq("id", userId)
    .maybeSingle();
  return (data as unknown as StaffRow | null) ?? null;
}

export interface ApplyPermissionsInput {
  userId: string;
  roleId: string;
  /** الصلاحيات المختارة في الواجهة. */
  selected: readonly string[];
}

/**
 * يحفظ الفرق بين الحالة الفعلية (الدور) والحالة المختارة:
 *   • متطابقة مع الدور → لا صف في user_permissions.
 *   • مختارة والدور مش بيمنحها → granted = true.
 *   • غير مختارة والدور بيمنحها → granted = false.
 * يحذف الـ overrides القديمة كلها أولاً ثم يكتب الجديدة.
 */
export async function applyUserPermissions({ userId, roleId, selected }: ApplyPermissionsInput) {
  const admin = supabaseAdmin();

  const [{ data: roleLinks }, { data: perms }] = await Promise.all([
    admin.from("role_permissions").select("permission_id").eq("role_id", roleId),
    admin.from("permissions").select("id, slug"),
  ]);

  const idBySlug = new Map(((perms ?? []) as PermissionRow[]).map((p) => [p.slug, p.id]));
  const rolePermissionIds = new Set(((roleLinks ?? []) as { permission_id: string }[]).map((row) => row.permission_id));
  const selectedSet = new Set(selected);

  const rows: { user_id: string; permission_id: string; granted: boolean }[] = [];
  for (const [slug, id] of idBySlug.entries()) {
    const fromRole = rolePermissionIds.has(id);
    const wanted = selectedSet.has(slug);
    if (wanted === fromRole) continue;
    rows.push({ user_id: userId, permission_id: id, granted: wanted });
  }

  // حذف القديم ثم إدخال الفروق الجديدة.
  const { error: deleteError } = await admin.from("user_permissions").delete().eq("user_id", userId);
  if (deleteError) throw new Error(deleteError.message);

  if (rows.length > 0) {
    const { error: insertError } = await admin.from("user_permissions").insert(rows);
    if (insertError) throw new Error(insertError.message);
  }

  return rows.length;
}

export async function applyDirectUserPermissions(userId: string, selected: readonly string[]) {
  const admin = supabaseAdmin();
  const { data: permissions, error: readError } = await admin.from("permissions").select("id,slug");
  if (readError) throw new Error(readError.message);

  const allowedSlugs = new Set(ALL_PERMISSIONS.map((permission) => permission.slug));
  const selectedSet = new Set(selected);
  const rows = ((permissions ?? []) as PermissionRow[])
    .filter((permission) => allowedSlugs.has(permission.slug) && selectedSet.has(permission.slug))
    .map((permission) => ({ user_id: userId, permission_id: permission.id, granted: true }));

  const { error: deleteError } = await admin.from("user_permissions").delete().eq("user_id", userId);
  if (deleteError) throw new Error(deleteError.message);
  if (rows.length === 0) return 0;

  const { error: insertError } = await admin.from("user_permissions").insert(rows);
  if (insertError) throw new Error(insertError.message);
  return rows.length;
}

/** صلاحيات مستخدم بعد التطبيق (للعرض في تبويب الصلاحيات). */
export async function readUserEffective(userId: string, roleId: string): Promise<Record<string, boolean>> {
  const admin = supabaseAdmin();
  const [{ data: roleLinks }, permissions] = await Promise.all([
    admin.from("role_permissions").select("permission_id").eq("role_id", roleId),
    listPermissions(),
  ]);
  const grantedIds = new Set(((roleLinks ?? []) as { permission_id: string }[]).map((row) => row.permission_id));
  const roleSlugs = permissions.filter((p) => grantedIds.has(p.id)).map((p) => p.slug);
  const overrides = await userOverrideMap(userId);
  return effectivePermissions(roleSlugs, overrides);
}
