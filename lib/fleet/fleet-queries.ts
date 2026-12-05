import "server-only";
import { getFirestore } from "firebase-admin/firestore";
import { getFirebaseAdminApp } from "@/lib/firebase/admin";
import type { FleetVehicle, MobilityDocumentRef, TransportCompany } from "@/types/mobility";

type SerializableDocMap = Record<string, MobilityDocumentRef>;

export type FleetDriverRow = {
  id: string;
  full_name: string;
  document_id: string;
  document_keys: string[];
  documents?: SerializableDocMap;
  phone: string;
  email: string;
  address?: string;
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

export type FleetRideRow = {
  id: string;
  driver_id: string;
  driver_name: string;
  vehicle_label: string;
  origin: string;
  destination: string;
  status: string;
  final_price: number;
  created_at: string;
};

export type FleetOverview = {
  company: TransportCompany;
  vehicles: FleetVehicle[];
  drivers: FleetDriverRow[];
  transactions: FleetWalletRow[];
  todayRides: FleetRideRow[];
};

function db() {
  return getFirestore(getFirebaseAdminApp());
}

function bogotaDateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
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

/** Carga vehículos, conductores, billetera y carreras del día de una empresa. */
export async function getFleetOverview(company: TransportCompany): Promise<FleetOverview> {
  const firestore = db();
  const [vehicles, drivers, transactions] = await Promise.all([
    firestore.collection("vehicles").where("company_id", "==", company.id).limit(100).get(),
    firestore.collection("drivers").where("company_id", "==", company.id).limit(100).get(),
    firestore.collection("wallet_transactions").where("company_id", "==", company.id).limit(15).get(),
  ]);

  const sortDocs = <T extends { data: () => Record<string, unknown> }>(docs: T[]) =>
    [...docs].sort((a, b) =>
      String(b.data().created_at ?? "").localeCompare(String(a.data().created_at ?? "")),
    );

  const vehicleRows = sortDocs(vehicles.docs).map(
    (doc) => ({ ...doc.data(), id: doc.id }) as FleetVehicle,
  );
  const vehicleById = new Map(vehicleRows.map((v) => [v.id, v]));

  const driverRows: FleetDriverRow[] = sortDocs(drivers.docs)
    .filter((doc) => String(doc.data()?.status ?? "") !== "archived")
    .map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      full_name: String(data.full_name ?? ""),
      document_id: String(data.document_id ?? ""),
      document_keys: Object.keys((data.documents as Record<string, unknown>) ?? {}),
      documents: (() => {
        const raw = data.documents;
        if (typeof raw !== "object" || raw === null) return undefined;
        const out: SerializableDocMap = {};
        for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
          if (typeof v === "object" && v !== null) {
            const docObj = v as Record<string, unknown>;
            if (typeof docObj.storagePath === "string" && typeof docObj.format === "string" && (docObj.resourceType === "raw" || docObj.resourceType === "image")) {
              out[k] = {
                storagePath: docObj.storagePath,
                resourceType: docObj.resourceType,
                format: docObj.format,
                ...(typeof docObj.uploadedAt === "string" ? { uploadedAt: docObj.uploadedAt } : {}),
                ...(typeof docObj.sizeBytes === "number" ? { sizeBytes: docObj.sizeBytes } : {}),
              };
            }
          }
        }
        return Object.keys(out).length > 0 ? out : undefined;
      })(),
      phone: String(data.phone ?? ""),
      email: String(data.email ?? ""),
      address: data.address ? String(data.address) : undefined,
      status: String(data.status ?? ""),
      assigned_vehicle_id: data.assigned_vehicle_id ? String(data.assigned_vehicle_id) : undefined,
    };
  });

  const driverIds = driverRows.map((d) => d.id);
  const driverMap = new Map(driverRows.map((d) => [d.id, d]));
  const todayKey = bogotaDateKey(new Date().toISOString());
  const todayRides: FleetRideRow[] = [];

  for (let i = 0; i < driverIds.length; i += 30) {
    const chunk = driverIds.slice(i, i + 30);
    const snap = await firestore
      .collection("rides")
      .where("driver_id", "in", chunk)
      .limit(100)
      .get();

    for (const doc of snap.docs) {
      const data = doc.data();
      const createdAt = String(data.created_at ?? "");
      if (bogotaDateKey(createdAt) !== todayKey) continue;
      const driverId = String(data.driver_id ?? "");
      const driver = driverMap.get(driverId);
      const assignedVehicle = driver?.assigned_vehicle_id
        ? vehicleById.get(driver.assigned_vehicle_id)
        : undefined;
      todayRides.push({
        id: doc.id,
        driver_id: driverId,
        driver_name: String(data.driver_name ?? driver?.full_name ?? "Conductor"),
        vehicle_label: assignedVehicle
          ? `${assignedVehicle.plate_or_serial} · ${assignedVehicle.brand_model}`
          : String(data.vehicle_description ?? "Vehículo asignado"),
        origin: String(data.origin ?? ""),
        destination: String(data.destination ?? ""),
        status: String(data.status ?? "pending"),
        final_price: Number(data.final_price ?? 0),
        created_at: createdAt,
      });
    }
  }

  todayRides.sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    company,
    vehicles: vehicleRows,
    drivers: driverRows,
    transactions: sortDocs(transactions.docs).slice(0, 15).map((doc) => {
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
    todayRides,
  };
}

export type AdminFleetData = {
  companies: TransportCompany[];
  pendingVehicles: (FleetVehicle & { company_name: string })[];
};

export async function getAdminFleetData(): Promise<AdminFleetData> {
  const firestore = db();
  try {
    const [companies, vehicles] = await Promise.all([
      firestore.collection("transport_companies").limit(100).get(),
      firestore
        .collection("vehicles")
        .where("verification_status", "==", "pending")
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
