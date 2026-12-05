/**
 * الصلاحيات المفصلة — المصدر الوحيد في لوحة التحكم.
 *
 * الوراثة: الصلاحية الافتراضية للموظف = صلاحيات دوره (role_permissions) + أي
 * overrides مصرّح بها (user_permissions granted = true) − أي overrides ممنوعة
 * (granted = false، وتتغلب على الدور — نفس منطق دالة has_permission).
 */

export interface PermissionOption {
  slug: string;
  label: string;
}

export interface PermissionGroup {
  label: string;
  items: PermissionOption[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    label: "المقالات",
    items: [
      { slug: "articles.create", label: "إنشاء مقال" },
      { slug: "articles.edit", label: "تعديل المقالات" },
      { slug: "articles.publish", label: "نشر المقالات" },
      { slug: "articles.schedule", label: "جدولة المقالات" },
      { slug: "articles.archive", label: "أرشفة المقالات" },
      { slug: "articles.feature", label: "تعيين عاجل أو مانشيت" },
      { slug: "articles.delete", label: "حذف المقالات" },
    ],
  },
  {
    label: "المحتوى",
    items: [
      { slug: "categories.manage", label: "إدارة الأقسام" },
      { slug: "categories.create", label: "إنشاء الأقسام" },
      { slug: "categories.edit", label: "تعديل الأقسام" },
      { slug: "categories.delete", label: "حذف الأقسام" },
      { slug: "archive.view", label: "عرض الأرشيف" },
      { slug: "trash.view", label: "عرض سلة المحذوفات" },
      { slug: "pages.manage", label: "إدارة الصفحات الثابتة" },
      { slug: "pages.publish", label: "إظهار وإخفاء الصفحات" },
      { slug: "messages.manage", label: "إدارة رسائل اتصل بنا" },
      { slug: "media.upload", label: "رفع الوسائط" },
      { slug: "media.manage", label: "إدارة مكتبة الوسائط" },
      { slug: "media.delete", label: "حذف الوسائط من Cloudinary" },
      { slug: "comments.moderate", label: "مراجعة التعليقات" },
    ],
  },
  {
    label: "الإعلانات",
    items: [
      { slug: "ads.manage", label: "إدارة الإعلانات" },
    ],
  },
  {
    label: "الإدارة",
    items: [
      { slug: "users.manage", label: "إدارة المستخدمين" },
      { slug: "roles.manage", label: "إدارة الأدوار" },
      { slug: "analytics.view", label: "عرض لوحة الإحصائيات" },
      { slug: "settings.manage", label: "إعدادات الموقع" },
      { slug: "settings.site", label: "إعدادات الموقع العامة" },
      { slug: "settings.appearance", label: "إعدادات المظهر والألوان" },
      { slug: "settings.nabd", label: "إدارة نبض اليوم" },
      { slug: "settings.maintenance", label: "تفعيل وضع الصيانة" },
      { slug: "audit.view", label: "سجل التدقيق والمشاهدات" },
    ],
  },
];

export const ALL_PERMISSIONS: PermissionOption[] = PERMISSION_GROUPS.flatMap((group) => group.items);

export function permissionLabel(slug: string): string {
  return ALL_PERMISSIONS.find((item) => item.slug === slug)?.label ?? slug;
}

/** أسماء الأدوار بالعربي — النظامية فقط تتغيّر، أي دور مخصص يُعرض باسمه كما هو. */
export const ROLE_LABELS: Record<string, string> = {
  super_admin: "مدير عام",
  editor: "محرر",
  author: "كاتب",
  moderator: "مشرف",
};

export function roleLabel(role: { slug: string; name: string } | null | undefined): string {
  if (!role) return "موظف";
  return ROLE_LABELS[role.slug] ?? role.name;
}

/** الصلاحيات الفعّالة = الدور، مع تطبيق الـ overrides (الممنوح يتغلب على الممنوع). */
export function effectivePermissions(
  roleSlugs: readonly string[],
  overrides: Record<string, boolean>,
): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  for (const { slug } of ALL_PERMISSIONS) {
    result[slug] = roleSlugs.includes(slug);
  }
  for (const [slug, granted] of Object.entries(overrides)) {
    if (slug in result) result[slug] = granted;
  }
  return result;
}
