-- 0036 — تسجيل مين راجع التعليق ومتى (تحسين اختياري)
--
-- اللوحة دلوقتي بتشتغل من غير العمودين دول (بتستخدم approved_at / approved_by).
-- تشغيل الملف ده اختياري: بيجهّز الجدول لو حبينا نسجّل كل مراجعة (اعتماد / Spam / رجوع للمراجعة).
-- الملف آمن لو اتشغّل أكتر من مرة.

alter table public.comments
  add column if not exists moderated_at timestamptz,
  add column if not exists moderated_by uuid references public.profiles(id) on delete set null;

comment on column public.comments.moderated_at is 'آخر وقت راجع فيه موظف التعليق.';
comment on column public.comments.moderated_by is 'آخر موظف راجع التعليق.';

notify pgrst, 'reload schema';
