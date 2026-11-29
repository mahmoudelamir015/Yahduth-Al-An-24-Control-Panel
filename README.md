This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

# لوحة تحكم «يحدث الآن 24»

لوحة Next.js لإدارة المقالات والأقسام والأرشيف وسلة المحذوفات والصفحات والموظفين والإعدادات.

## التشغيل المحلي

- Node.js 20 أو أحدث
- pnpm 9 أو أحدث
- تطبيق migrations Supabase المطلوبة

```powershell
cd "Yahduth Al-An 24 Control Panel"
pnpm install
Copy-Item .env.example .env.local
pnpm dev
```

تعمل اللوحة على `http://localhost:3001`.

## متغيرات البيئة

```env
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_SITE_URL=http://localhost:3000
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

`SUPABASE_SERVICE_ROLE_KEY` سر للسيرفر فقط ولا يجوز وضعه في كود المتصفح.

## الميزات

- إدارة المقالات وإنشاءها وتعديلها ونشرها وجدولتها.
- الأقسام، الأرشيف، والسلة والحذف النهائي الصريح.
- صلاحيات RBAC للموظفين والأدوار.
- محرر صفحات مع تعقيم HTML.
- رفع وحذف الوسائط عبر Cloudinary.
- رسائل اتصل بنا، الإعدادات، التحليلات، وسجل التدقيق.

## قاعدة البيانات

من مجلد المشروع الرئيسي:

```powershell
powershell -ExecutionPolicy Bypass -File supabase/build-combined.ps1
```

أثبت الملفات المرتبة في `supabase/migrations/_combined.sql` داخل Supabase SQL Editor أو من خلال سكربت الإدارة بعد توفير `SUPABASE_ACCESS_TOKEN`.

## Deploy

- أنشئ مشروع Vercel منفصلاً لمجلد `Yahduth Al-An 24 Control Panel`.
- ضع متغيرات Supabase وCloudinary في بيئة Production.
- تأكد أن `NEXT_PUBLIC_SITE_URL` يشير إلى اسم الموقع العام النهائي.
- نفّذ build ثم فعّل domain اللوحة:

```powershell
pnpm build
```
