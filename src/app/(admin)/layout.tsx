import { AdminShell } from "@/components/AdminShell";
import { requireStaff } from "@/lib/auth";
import { roleLabel } from "@/lib/permissions";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const role = staff.profile.roles as unknown as { name: string; slug: string } | null;
  return (
    <AdminShell
      fullName={staff.profile.full_name || staff.profile.email}
      avatarUrl={staff.profile.avatar_url}
      roleName={roleLabel(role)}
      permissions={staff.permissions}
    >
      {children}
    </AdminShell>
  );
}
