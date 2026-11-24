import { requireStaff } from "@/lib/auth";

export default async function DashboardPage() {
  const staff = await requireStaff();
  const role = staff.profile.roles as unknown as { name: string } | null;
  return (
    <section>
      <h1 className="text-2xl font-bold text-slate-900">مرحبًا، {staff.profile.full_name || staff.profile.email}</h1>
      <p className="mt-2 text-slate-500">دورك الحالي: {role?.name || "موظف"}</p>
    </section>
  );
}
