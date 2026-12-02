import "server-only";
import { getFirestore } from "firebase-admin/firestore";
import { getFirebaseAdminApp } from "@/lib/firebase/admin";
import type { FleetVehicle, TransportCompany } from "@/types/mobility";

export type FleetDriverRow = {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  status: string;
  assigned_vehicle_id?: string;
};

export type FleetWalletRow = {
  id: string;
  type: string;
  amount: number;
  balance_after: number;
  description: string;
  created_at: string;
};

export type FleetOverview = {
  company: TransportCompany;
  vehicles: FleetVehicle[];
  drivers: FleetDriverRow[];
  transactions: FleetWalletRow[];
};

function db() {
  return getFirestore(getFirebaseAdminApp());
}

export async function findCompanyByOwner(uid: string): Promise<TransportCompany | null> {
  const snapshot = await db()
    .collection("transport_companies")
    .where("owner_uid", "==", uid)
    .limit(1)
    .get();
  if (snapshot.empty) return null;
  return { ...snapshot.docs[0].data(), id: snapshot.docs[0].id } as TransportCompany;
}

export async function findCompanyById(companyId: string): Promise<TransportCompany | null> {
  const snapshot = await db().collection("transport_companies").doc(companyId).get();
  return snapshot.exists ? ({ ...snapshot.data(), id: snapshot.id } as TransportCompany) : null;
}

/** Carga vehículos, conductores y billetera de una empresa ya autorizada por el llamador. */
export async function getFleetOverview(company: TransportCompany): Promise<FleetOverview> {
  const firestore = db();
  const [vehicles, drivers, transactions] = await Promise.all([
    firestore
      .collection("vehicles")
      .where("company_id", "==", company.id)
      .orderBy("created_at", "desc")
      .limit(100)
      .get(),
    firestore
      .collection("drivers")
      .where("company_id", "==", company.id)
      .orderBy("created_at", "desc")
      .limit(100)
      .get(),
    firestore
      .collection("wallet_transactions")
      .where("company_id", "==", company.id)
      .orderBy("created_at", "desc")
      .limit(15)
      .get(),
  ]);

  return {
    company,
    vehicles: vehicles.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as FleetVehicle),
    drivers: drivers.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        full_name: String(data.full_name ?? ""),
        phone: String(data.phone ?? ""),
        email: String(data.email ?? ""),
        status: String(data.status ?? ""),
        assigned_vehicle_id: data.assigned_vehicle_id ? String(data.assigned_vehicle_id) : undefined,
      };
    }),
    transactions: transactions.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        type: String(data.type ?? ""),
        amount: Number(data.amount ?? 0),
        balance_after: Number(data.balance_after ?? 0),
        description: String(data.description ?? ""),
        created_at: String(data.created_at ?? ""),
      };
    }),
  };
}

export type AdminFleetData = {
  companies: TransportCompany[];
  pendingVehicles: (FleetVehicle & { company_name: string })[];
};

/** Empresas (pendientes primero) y vehículos pendientes de verificación para `/admin`. */
export async function getAdminFleetData(): Promise<AdminFleetData> {
  const firestore = db();
  try {
    const [companies, vehicles] = await Promise.all([
      firestore.collection("transport_companies").orderBy("created_at", "desc").limit(100).get(),
      firestore
        .collection("vehicles")
        .where("verification_status", "==", "pending")
        .orderBy("created_at", "desc")
        .limit(100)
        .get(),
    ]);

    const companyList = companies.docs.map(
      (doc) => ({ ...doc.data(), id: doc.id }) as TransportCompany,
    );
    const names = new Map(companyList.map((company) => [company.id, company.legal_name]));

    return {
      companies: companyList.sort(
        (a, b) =>
          Number(b.status === "pending_approval") - Number(a.status === "pending_approval"),
      ),
      pendingVehicles: vehicles.docs.map((doc) => {
        const vehicle = { ...doc.data(), id: doc.id } as FleetVehicle;
        return { ...vehicle, company_name: names.get(vehicle.company_id ?? "") ?? "—" };
      }),
    };
  } catch (error: unknown) {
    console.error("[FLEET] Error cargando datos de flota para admin:", error);
    return { companies: [], pendingVehicles: [] };
  }
}
