import { getFirestore } from "firebase-admin/firestore";
import { getFirebaseAdminApp, hasFirebaseAdminConfig } from "@/lib/firebase/admin";

export type WalletTargetDriver = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  wallet_balance: number;
  company_id: string | null;
  status: string;
};

export type WalletTargetCompany = {
  id: string;
  legal_name: string;
  nit: string;
  wallet_balance: number;
  status: string;
};

export type AdminWalletTransaction = {
  id: string;
  target_type: "driver" | "company";
  target_name: string;
  driver_id: string;
  company_id: string | null;
  type: string;
  amount: number;
  balance_after: number;
  payment_method: string | null;
  reference: string | null;
  description: string;
  created_at: string;
  created_by: string | null;
};

export type AdminWalletData = {
  drivers: WalletTargetDriver[];
  companies: WalletTargetCompany[];
  recentTransactions: AdminWalletTransaction[];
};

export async function getAdminWalletData(): Promise<AdminWalletData> {
  if (!hasFirebaseAdminConfig()) {
    return { drivers: [], companies: [], recentTransactions: [] };
  }

  const db = getFirestore(getFirebaseAdminApp());

  const [driversSnap, companiesSnap, txSnap] = await Promise.all([
    db.collection("drivers").get(),
    db.collection("transport_companies").get(),
    db.collection("wallet_transactions").orderBy("created_at", "desc").limit(25).get(),
  ]);

  const drivers: WalletTargetDriver[] = driversSnap.docs
    .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        full_name: String(d.full_name || d.name || "Conductor sin nombre"),
        email: String(d.email || ""),
        phone: String(d.phone || ""),
        wallet_balance: Number(d.wallet_balance || 0),
        company_id: d.company_id ? String(d.company_id) : null,
        status: String(d.status || "pending"),
      };
    })
    .filter((d) => d.status !== "archived")
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "es-CO"));

  const companies: WalletTargetCompany[] = companiesSnap.docs
    .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        legal_name: String(d.legal_name || d.trade_name || d.name || "Empresa sin nombre"),
        nit: String(d.nit || ""),
        wallet_balance: Number(d.wallet_balance || 0),
        status: String(d.status || "active"),
      };
    })
    .filter((c) => c.status !== "archived")
    .sort((a, b) => a.legal_name.localeCompare(b.legal_name, "es-CO"));

  const driverMap = new Map(drivers.map((d) => [d.id, d.full_name]));
  const companyMap = new Map(companies.map((c) => [c.id, c.legal_name]));

  const recentTransactions: AdminWalletTransaction[] = txSnap.docs.map((doc) => {
    const d = doc.data();
    const companyId = d.company_id ? String(d.company_id) : null;
    const driverId = String(d.driver_id || "");
    const targetType: "driver" | "company" =
      d.target_type === "company" || (!driverId && companyId) ? "company" : "driver";
    const targetName =
      String(d.target_name || "") ||
      (targetType === "company"
        ? (companyId && companyMap.get(companyId)) || "Empresa"
        : driverMap.get(driverId) || "Conductor");

    return {
      id: doc.id,
      target_type: targetType,
      target_name: targetName,
      driver_id: driverId,
      company_id: companyId,
      type: String(d.type || "topup"),
      amount: Number(d.amount || 0),
      balance_after: Number(d.balance_after || 0),
      payment_method: d.payment_method ? String(d.payment_method) : null,
      reference: d.reference ? String(d.reference) : null,
      description: String(d.description || ""),
      created_at: String(d.created_at || new Date().toISOString()),
      created_by: d.created_by ? String(d.created_by) : null,
    };
  });

  return { drivers, companies, recentTransactions };
}
