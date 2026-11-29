"use client";

import dynamic from "next/dynamic";
import type { RideMapProps } from "@/components/rides/ride-map-client";

const RideMapClient = dynamic(() => import("@/components/rides/ride-map-client"), {
  ssr: false,
  loading: () => (
    <div className="space-y-6">
      <div className="flex h-[450px] items-center justify-center rounded-3xl bg-ink/5 animate-pulse">
        <p className="text-ink/40 font-bold uppercase tracking-widest text-xs">
          Cargando Mapa...
        </p>
      </div>
      <div className="h-[190px] rounded-[24px] bg-ink/5 animate-pulse" />
    </div>
  ),
});

export function RideMapWrapper(props: RideMapProps) {
  return <RideMapClient {...props} />;
}