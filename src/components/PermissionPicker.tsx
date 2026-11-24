"use client";

import { useState } from "react";

export interface PermissionOption {
  slug: string;
  label: string;
}

export interface PermissionGroup {
  label: string;
  items: PermissionOption[];
}

interface Props {
  roles: { id: string; name: string }[];
  groups: readonly PermissionGroup[];
  /** Record<role_id, permission slug[]> — صلاحيات كل دور الافتراضية. */
  roleDefaults: Record<string, string[]>;
  /** صلاحيات الموظف المخزنة (للاختيار الافتراضي) — للتعديل. */
  initialRoleId?: string;
  initialSelected?: string[];
  disabled?: boolean;
  disabledRoleIds?: string[];
}

/**
 * اختيار الدور + مربعات الصلاحيات المفصلة.
 * تختار دور → تُحدَّد صلاحياته الافتراضية تلقائياً، وبعدها تقدر تعدّل أي مربع يدوياً.
 * الحقول تُرسل كـ roleId + permission (متكررة) لمكان واحد لكل صلاحية.
 */
export function PermissionPicker({
  roles,
  groups,
  roleDefaults,
  initialRoleId,
  initialSelected,
  disabled = false,
  disabledRoleIds = [],
}: Props) {
  const [roleId, setRoleId] = useState(initialRoleId ?? roles[0]?.id ?? "");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialSelected ?? []));

  function chooseRole(nextRoleId: string) {
    setRoleId(nextRoleId);
    setSelected(new Set(roleDefaults[nextRoleId] ?? []));
  }

  function toggle(slug: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  const defaults = new Set(roleDefaults[roleId] ?? []);
  const selectedCount = selected.size;

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="roleId" className="mb-2 block text-sm font-medium text-slate-700">الدور</label>
        <select
          id="roleId"
          name="roleId"
          required
          value={roleId}
          disabled={disabled}
          onChange={(event) => chooseRole(event.target.value)}
          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-red-600 disabled:bg-slate-100"
        >
          {roles.map((role) => (
            <option key={role.id} value={role.id} disabled={disabledRoleIds.includes(role.id)}>
              {role.name}
            </option>
          ))}
        </select>
        <p className="mt-2 text-xs text-slate-500">
          اختيار الدور يحدد الصلاحيات الافتراضية تلقائياً — وتقدر تعدّل أي صلاحية يدوياً من القائمة تحت.
        </p>
      </div>

      <fieldset className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <legend className="px-2 text-sm font-bold text-slate-800">
          الصلاحيات <span className="font-normal text-slate-500">({selectedCount} مختارة)</span>
        </legend>
        <div className="grid gap-5 md:grid-cols-3">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-red-700">{group.label}</p>
              <ul className="space-y-2">
                {group.items.map((item) => {
                  const fromRole = defaults.has(item.slug);
                  const checked = selected.has(item.slug);
                  const changed = checked !== fromRole;
                  return (
                    <li key={item.slug}>
                      <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-white px-2.5 py-2 text-sm text-slate-700 hover:bg-red-50/60">
                        <input
                          type="checkbox"
                          name="permission"
                          value={item.slug}
                          checked={checked}
                          disabled={disabled}
                          onChange={() => toggle(item.slug)}
                          className="mt-0.5 h-4 w-4 accent-red-700"
                        />
                        <span className="flex-1">
                          {item.label}
                          {changed && (
                            <span className={`ms-2 rounded px-1.5 py-0.5 text-[10px] font-bold ${checked ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                              {checked ? "مضافة" : "مسحوبة"}
                            </span>
                          )}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        {selectedCount === 0 && (
          <p className="mt-3 text-xs font-bold text-amber-600">تنبيه: الموظف من غير أي صلاحية لن يستطيع العمل في اللوحة.</p>
        )}
      </fieldset>
    </div>
  );
}
