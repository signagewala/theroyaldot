import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/auth";
import AdminDashboard from "./AdminDashboard";

export const instant = false;

export default async function AdminPage() {
  const session = await getStaffSession();
  if (!session) redirect("/admin/login");

  return <AdminDashboard name={session.name} role={session.role} />;
}
