import { redirect } from "next/navigation";
import { RideMapWrapper } from "@/components/rides/ride-map-wrapper";
import { getServerAuthSession } from "@/lib/auth/server";
import { getFirebaseAdminFirestore } from "@/lib/firebase/admin";
import { POPULAR_DESTINATIONS } from "@/lib/rides/popular-destinations";
import { isVehicleCategoryId } from "@/types/mobility";

export default async function PedirVehiculoPage({
  searchParams,
}: {
  searchParams: Promise<{ vehicle?: string; dest?: string }>;
}) {
  const { vehicle, dest } = await searchParams;
  const initialVehicle = vehicle && isVehicleCategoryId(vehicle) ? vehicle : undefined;
  const initialDestination = POPULAR_DESTINATIONS.find((item) => item.id === dest)?.id;

  const session = await getServerAuthSession();
  if (!session) {
    redirect("/ingresar");
  }

  const userSnapshot = await getFirebaseAdminFirestore().collection("users").doc(session.user.uid).get();
  const userData = userSnapshot.data() as
    | { phone?: unknown; whatsapp?: unknown; phoneNumber?: unknown }
    | undefined;
  const initialPhone =
    [userData?.phone, userData?.whatsapp, userData?.phoneNumber].find(
      (value): value is string => typeof value === "string" && value.trim().length > 0,
    ) ?? "";

  return (
    <main className="min-h-screen bg-[#121316]">
      <div className="mx-auto max-w-2xl">
        <RideMapWrapper
          userName={session.user.displayName || "Turista"}
          userPhone={initialPhone}
          initialVehicle={initialVehicle}
          initialDestination={initialDestination}
        />
      </div>
    </main>
  );
}
