import { AdminDashboard } from "@/components/dashboards/admin-dashboard";
import { requireRole } from "@/lib/auth/server";
import { getAdminDashboardFullData } from "@/lib/dashboards/data";
import { getAdminFleetData } from "@/lib/fleet/fleet-queries";
import { getAdminWalletData } from "@/lib/wallet/admin-wallet-queries";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireRole(["admin", "super_admin"], {
    nextPath: "/admin",
  });

  const [data, fleetData, walletData] = await Promise.all([
    getAdminDashboardFullData(),
    getAdminFleetData(),
    getAdminWalletData(),
  ]);

  return <AdminDashboard data={data} fleetData={fleetData} walletData={walletData} />;
}
