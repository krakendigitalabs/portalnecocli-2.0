"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useState } from "react";
import { RideCard } from "@/components/driver/ride-card";
import type { Ride } from "@/types/ride";

interface RideBoardProps {
  rides: Ride[];
  walletBalance: number;
  companyName?: string;
  onAcceptRide: (rideId: string) => Promise<void>;
}

/**
 * Tablero en tiempo real de carreras disponibles para el conductor.
 * En producción se alimentará con Firestore onSnapshot.
 */
export function RideBoard({ rides, walletBalance, companyName, onAcceptRide }: RideBoardProps) {
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const openRides = rides.filter((r) => r.status === "OPEN");
  const activeRide = rides.find((r) => r.status === "ACCEPTED" || r.status === "IN_PROGRESS");
  const [_completing, setCompleting] = useState(false);

  const handleAccept = useCallback(
    async (rideId: string) => {
      setAcceptingId(rideId);
      try {
        await onAcceptRide(rideId);
      } catch (err) {
        console.error("Error aceptando carrera:", err);
      } finally {
        setAcceptingId(null);
      }
    },
    [onAcceptRide],
  );

  async function _handleComplete() {
    if (!activeRide) return;
    setCompleting(true);
    try {
      const { completeRideAction } = await import("@/lib/rides/ride-actions");
      const res = await completeRideAction(activeRide.id, activeRide.driver_id!);
      if (!res.success) {
        alert(`Error al completar: ${res.error}`);
      } else {
        alert("¡Carrera Completada Exitosamente!");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setCompleting(false);
    }
  }

  if (activeRide) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 mb-2 px-1">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <h2 className="text-sm font-bold text-emerald-400 uppercase tracking-widest">
            Carrera en Curso
          </h2>
        </div>
        <RideCard
          ride={activeRide}
          onAccept={handleAccept}
          isAccepting={false}
          walletBalance={walletBalance}
          companyName={companyName}
        />
      </div>
    );
  }

  if (openRides.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <span className="text-5xl mb-4">🏖️</span>
        <h3 className="text-xl font-bold text-white/80 mb-2">Sin carreras por ahora</h3>
        <p className="text-sm text-white/40 max-w-xs">
          Mantén esta pantalla abierta. Las nuevas carreras aparecerán automáticamente aquí.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 mb-2">
        <h2 className="text-sm font-bold text-white/50 uppercase tracking-widest break-words">
          🛺 Carreras Disponibles
        </h2>
        <span className="bg-emerald-500/20 text-emerald-400 text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap">
          {openRides.length} {openRides.length === 1 ? "nueva" : "nuevas"}
        </span>
      </div>

      <AnimatePresence mode="popLayout">
        {openRides.map((ride) => (
          <RideCard
            key={ride.id}
            ride={ride}
            onAccept={handleAccept}
            isAccepting={acceptingId === ride.id}
            walletBalance={walletBalance}
            companyName={companyName}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
