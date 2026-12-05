-- 0035 — إدارة «نبض اليوم» من لوحة التحكم
--
-- 1) عمود الإعدادات اللي الموقع العام بيقرأه (نفس عمود migration 0034 في مستودع
--    الموقع: site_settings.nabd). الملف آمن لو اتشغّل أكتر من مرة أو بعد 0034،
--    لأنه add column if not exists بنفس القيمة الافتراضية.
-- 2) صلاحية settings.nabd عشان المدير العام يقدر يمنح «إدارة نبض اليوم» لأي
--    موظف من صفحة الموظفين، من غير ما يمنحه كل الإعدادات.

alter table public.site_settings
  add column if not exists nabd jsonb not null
  default '{"enabled": true, "prayers": true, "cityPicker": true, "install": true, "defaultCity": "cairo"}'::jsonb;

comment on column public.site_settings.nabd is
  'إعدادات شريط نبض اليوم: enabled (الشريط كله)، prayers (المواقيت)، cityPicker (تغيير المدينة)، install (زرار تثبيت التطبيق)، defaultCity (شريحة المدينة الافتراضية من قائمة المدن).';

insert into public.permissions (slug, description)
values ('settings.nabd', 'إدارة نبض اليوم')
on conflict (slug) do update
set description = excluded.description;

insert into public.role_permissions (role_id, permission_id)
select role.id, permission.id
from public.roles role
join public.permissions permission on permission.slug = 'settings.nabd'
where role.slug = 'super_admin'
on conflict do nothing;

notify pgrst, 'reload schema';
