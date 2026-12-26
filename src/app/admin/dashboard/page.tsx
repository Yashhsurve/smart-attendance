import { requirePageRole } from "@/lib/auth";
import { getDashboardAnalytics } from "@/lib/analytics";
import { AnalyticsDashboard } from "@/components/admin/analytics-dashboard";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  await requirePageRole(["admin"]);
  const analytics = await getDashboardAnalytics();
  return <AnalyticsDashboard data={analytics} />;
}
