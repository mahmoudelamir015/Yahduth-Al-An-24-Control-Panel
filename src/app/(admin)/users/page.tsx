import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";
import { PermissionPicker } from "@/components/PermissionPicker";
import { UserDeleteButton } from "@/components/UserDeleteButton";
import { requireStaff } from "@/lib/auth";
import { PERMISSION_GROUPS, ROLE_LABELS, roleLabel } from "@/lib/permissions";
import { listPermissions, listRoles, listStaff, rolePermissionMap, userOverrideMap } from "@/lib/staff";

const fieldClass = "h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-red-600";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const staff = await requireStaff();
  if (!staff.permissions["users.manage"]) redirect("/dashboard");

  const { edit } = await searchParams;
  const [roles, staffRows, roleDefaults, permissionRows] = await Promise.all([
    listRoles(),
    listStaff(),
    rolePermissionMap(),
    listPermissions(),
  ]);

  const rolesWithLabels = roles.map((role) => ({ ...role, name: ROLE_LABELS[role.slug] ?? role.name }));
  const editableRoles = staff.isSuperAdmin ? rolesWithLabels : rolesWithLabels.filter((role) => role.slug !== "super_admin");

  // الصلاحيات من جدول permissions مباشرة (أي صلاحية جديدة في الـ DB تظهر تلقائياً)،
  // مع الحفاظ على ترتيب المجموعات، وأي صلاحية مش معروفة تنزل في مجموعة "أخرى".
  const groupSlugs = new Set(PERMISSION_GROUPS.flatMap((group) => group.items.map((item) => item.slug)));
  const knownGroups = PERMISSION_GROUPS.map((group) => ({
    label: group.label,
    items: permissionRows
      .filter((permission) => group.items.some((item) => item.slug === permission.slug))
      .map((permission) => ({ slug: permission.slug, label: permission.description || permission.slug })),
  })).filter((group) => group.items.length > 0);
  const unknownItems = permissionRows
    .filter((permission) => !groupSlugs.has(permission.slug))
    .map((permission) => ({ slug: permission.slug, label: permission.description || permission.slug }));
  const groups = unknownItems.length > 0 ? [...knownGroups, { label: "أخرى", items: unknownItems }] : knownGroups;

  const editing = edit ? staffRows.find((row) => row.id === edit) ?? null : null;
  const editingOverrides = editing ? await userOverrideMap(editing.id) : {};
  const editingDefaults = editing?.role_id ? roleDefaults[editing.role_id] ?? [] : [];
  const editingSelected = editing
    ? Object.fromEntries(editingDefaults.map((slug) => [slug, !(slug in editingOverrides)]))
    : {};
  const editingSelectedSlugs = Object.entries({ ...editingSelected, ...editingOverrides })
    .filter(([, granted]) => granted)
    .map(([slug]) => slug);

  return (
    <section className="space-y-6">
      <AdminBreadcrumbs />
      {editing ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">تعديل الموظف</h1>
              <p className="mt-1 text-sm text-slate-500">
                {editing.full_name || editing.email} — <span dir="ltr">{editing.email}</span>
              </p>
            </div>
            <Link href="/users" className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
              إضافة موظف جديد
            </Link>
          </div>
          <form action={`/api/users/${editing.id}/update`} method="post" className="grid gap-5">
            <div>
              <label htmlFor="fullName" className="mb-2 block text-sm font-medium text-slate-700">الاسم الكامل</label>
              <input id="fullName" name="fullName" required defaultValue={editing.full_name ?? ""} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="phone" className="mb-2 block text-sm font-medium text-slate-700">رقم الموبايل (للدخول بالرقم)</label>
              <input
                id="phone"
                name="phone"
                type="tel"
                dir="ltr"
                inputMode="tel"
                placeholder="01012345678"
                defaultValue={editing.phone ?? ""}
                className={`${fieldClass} text-left`}
              />
              <p className="mt-1 text-xs text-slate-500">الصيغة المقبولة: 01012345678 أو +201012345678. سيب الحقل فاضي لو الموظف هيدخل بالبريد.</p>
            </div>
            <PermissionPicker
              roles={editableRoles.map(({ id, name }) => ({ id, name }))}
              groups={groups}
              roleDefaults={roleDefaults}
              initialRoleId={editing.role_id ?? undefined}
              initialSelected={editingSelectedSlugs}
            />
            <button type="submit" className="h-11 w-fit rounded-lg bg-red-700 px-6 font-bold text-white hover:bg-red-800">
              حفظ التعديلات
            </button>
          </form>
        </div>
      ) : (
        <div className="max-w-3xl rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">إضافة موظف</h1>
              <p className="mt-1 text-sm text-slate-500">اختيار الدور بيحدّد الصلاحيات الافتراضية، وتقدر تعدّل أي صلاحية من المربعات.</p>
            </div>
            <Link href="/users" className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
              رجوع لإدارة الموظفين
            </Link>
          </div>
          <form action="/api/users/create" method="post" className="grid gap-5">
            <div>
              <label htmlFor="fullName" className="mb-2 block text-sm font-medium text-slate-700">الاسم الكامل</label>
              <input id="fullName" name="fullName" required className={fieldClass} />
            </div>
            <div>
              <label htmlFor="email" className="mb-2 block text-sm font-medium text-slate-700">البريد الإلكتروني</label>
              <input id="email" name="email" type="email" required dir="ltr" className={`${fieldClass} text-left`} />
            </div>
            <div>
              <label htmlFor="phone" className="mb-2 block text-sm font-medium text-slate-700">رقم الموبايل (اختياري)</label>
              <input id="phone" name="phone" type="tel" dir="ltr" inputMode="tel" placeholder="01012345678" className={`${fieldClass} text-left`} />
              <p className="mt-1 text-xs text-slate-500">لو أضفت الرقم، الموظف يقدر يدخل من تبويب «رقم الموبايل» بنفس كلمة المرور.</p>
            </div>
            <div>
              <label htmlFor="password" className="mb-2 block text-sm font-medium text-slate-700">كلمة المرور</label>
              <input id="password" name="password" type="password" required minLength={8} dir="ltr" className={`${fieldClass} text-left`} />
            </div>
            <PermissionPicker
              roles={editableRoles.map(({ id, name }) => ({ id, name }))}
              groups={groups}
              roleDefaults={roleDefaults}
              initialRoleId={editableRoles[0]?.id}
              initialSelected={editableRoles[0] ? roleDefaults[editableRoles[0].id] ?? [] : []}
            />
            <button type="submit" className="h-11 w-fit rounded-lg bg-red-700 px-6 font-bold text-white hover:bg-red-800">
              إضافة الموظف
            </button>
          </form>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-bold text-slate-900">الموظفون ({staffRows.length})</h2>
        </div>
        <table className="w-full text-right text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-bold">الاسم</th>
              <th className="px-4 py-3 font-bold">البريد</th>
              <th className="px-4 py-3 font-bold">الدور</th>
              <th className="px-4 py-3 font-bold">الحالة</th>
              <th className="px-4 py-3 font-bold">إجراء</th>
            </tr>
          </thead>
          <tbody>
            {staffRows.map((row) => (
              <tr key={row.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium text-slate-900">{row.full_name || "—"}</td>
                <td className="px-4 py-3 text-slate-500" dir="ltr">{row.email}</td>
                <td className="px-4 py-3 text-slate-600">{roleLabel(row.roles)}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${row.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                    {row.status === "active" ? "نشط" : row.status === "invited" ? "مدعو" : "موقوف"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Link href={`/users?edit=${row.id}`} className="font-bold text-red-700 hover:underline">تعديل</Link>
                    {row.id !== staff.user.id && (
                      <>
                        <form action={`/api/users/${row.id}/actions`} method="post">
                          <input type="hidden" name="action" value="toggle" />
                          <button
                            type="submit"
                            className={`font-bold hover:underline ${row.status === "active" ? "text-amber-700" : "text-emerald-700"}`}
                            title={row.status === "active" ? "إيقاف الحساب: مش هيقدر يسجّل دخول" : "تفعيل الحساب"}
                          >
                            {row.status === "active" ? "إيقاف" : "تفعيل"}
                          </button>
                        </form>
                        <UserDeleteButton userId={row.id} userName={row.full_name || row.email} />
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {staffRows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">لا يوجد موظفون بعد.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
