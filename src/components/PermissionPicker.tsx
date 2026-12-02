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
  groups: readonly PermissionGroup[];
  initialSelected?: string[];
  disabled?: boolean;
}

/**
 * مربعات الصلاحيات مستقلة عن الأدوار؛ الحقول ترسل permission المتكرر فقط.
 */
export function PermissionPicker({
  groups,
  initialSelected,
  disabled = false,
}: Props) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialSelected ?? []));

  function toggle(slug: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  const selectedCount = selected.size;

  return (
    <div className="space-y-5">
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
                  const checked = selected.has(item.slug);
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
