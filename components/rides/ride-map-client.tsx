"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SurfaceCard } from "@/components/ui/surface-card";
import { createRideAction } from "@/lib/rides/ride-actions";

export interface RideMapProps {
  userId: string;
  userName: string;
  userPhone: string;
}

interface Coords {
  lat: number;
  lng: number;
}

const NECOCLI_CENTER: Coords = { lat: 8.4239, lng: -76.7828 };
const BASE_FARE_COP = 6600;
const BASE_DISTANCE_KM = 3;
const EXTRA_KM_RATE_COP = 1500;

function createPinIcon(bgColor: string, emoji: string) {
  return L.divIcon({
    className: "custom-ride-pin",
    html: `
      <div style="
        width: 34px;
        height: 34px;
        border-radius: 9999px 9999px 9999px 0;
        background: ${bgColor};
        transform: rotate(-45deg);
        border: 3px solid #ffffff;
        box-shadow: 0 4px 10px rgba(0,0,0,0.28);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <span style="transform: rotate(45deg); font-size: 15px; line-height: 1;">${emoji}</span>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -34],
  });
}

const originIcon = createPinIcon("#16a34a", "📍");
const destinationIcon = createPinIcon("#dc2626", "🏁");

function calculateDistanceKm(a: Coords, b: Coords): number {
  const R = 6371;
  const dLat = (b.lat - a.lat) * (Math.PI / 180);
  const dLon = (b.lng - a.lng) * (Math.PI / 180);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(a.lat * (Math.PI / 180)) *
      Math.cos(b.lat * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  return R * c;
}

function estimateFare(distanceKm: number): number {
  const extraKm = Math.max(0, distanceKm - BASE_DISTANCE_KM);
  const raw = BASE_FARE_COP + extraKm * EXTRA_KM_RATE_COP;
  return Math.max(BASE_FARE_COP, Math.round(raw / 100) * 100);
}

async function getAddressFromCoords(lat: number, lng: number): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=es`,
      { signal: controller.signal },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    if (data?.address) {
      const road = data.address.road || data.address.pedestrian || "";
      const neighbourhood =
        data.address.neighbourhood ||
        data.address.suburb ||
        data.address.village ||
        data.address.town ||
        "Necoclí";
      const address = road ? `${road}, ${neighbourhood}` : neighbourhood;
      return `${address} - GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    }
  } catch (err) {
    console.warn("[RideMap] Geocoding omitido, usando coordenadas:", err);
  } finally {
    clearTimeout(timeout);
  }

  return `Necoclí - GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

function MapClickHandler({ onSelectDestination }: { onSelectDestination: (pos: Coords) => void }) {
  useMapEvents({
    click(e) {
      onSelectDestination({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

function RecenterButton({ target }: { target: Coords }) {
  const map = useMap();
  const btnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (btnRef.current) {
      L.DomEvent.disableClickPropagation(btnRef.current);
    }
  }, []);

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={() => map.flyTo([target.lat, target.lng], 16, { duration: 0.6 })}
      className="absolute bottom-4 right-4 z-[1000] bg-white/95 hover:bg-white text-ink text-xs font-bold px-3 py-2 rounded-full shadow-md border border-ink/10 transition-colors cursor-pointer"
    >
      🎯 Centrar origen
    </button>
  );
}

export default function RideMapClient({ userId, userName, userPhone }: RideMapProps) {
  const router = useRouter();
  const [origin, setOrigin] = useState<Coords | null>(null);
  const [usedFallbackOrigin, setUsedFallbackOrigin] = useState(false);
  const [destination, setDestination] = useState<Coords | null>(null);
  const [notes, setNotes] = useState("");
  const [phoneInput, setPhoneInput] = useState(userPhone || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const applyFallback = () => {
      if (cancelled) return;
      setOrigin(NECOCLI_CENTER);
      setUsedFallbackOrigin(true);
    };

    if (!("geolocation" in navigator)) {
      applyFallback();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (cancelled) return;
        setOrigin({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setUsedFallbackOrigin(false);
      },
      (geoErr) => {
        console.warn("[RideMap] Error obteniendo GPS:", geoErr.message);
        applyFallback();
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 30000,
      },
    );

    return () => {
      cancelled = true;
    };
  }, []);

  const originEventHandlers = useMemo<L.LeafletEventHandlerFnMap>(
    () => ({
      dragend(e) {
        const marker = e.target as L.Marker;
        const pos = marker.getLatLng();
        setOrigin({ lat: pos.lat, lng: pos.lng });
        setUsedFallbackOrigin(false);
      },
    }),
    [],
  );

  if (!origin) {
    return (
      <div className="space-y-6">
        <div className="flex h-[450px] items-center justify-center rounded-3xl bg-ink/5 animate-pulse">
          <p className="text-ink/40 font-bold uppercase tracking-widest text-xs">
            Obteniendo tu ubicación...
          </p>
        </div>
        <div className="h-[190px] rounded-[24px] bg-ink/5 animate-pulse" />
      </div>
    );
  }

  const distance = destination ? calculateDistanceKm(origin, destination) : 0;
  const estimatedFare = destination ? estimateFare(distance) : 0;
  const cleanPhone = phoneInput.replace(/\D/g, "");

  async function handleRequestRide() {
    if (!origin || !destination || loading) return;

    if (cleanPhone.length < 7) {
      setError("Ingresa un número de celular válido para que el conductor pueda contactarte.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const originAddress = await getAddressFromCoords(origin.lat, origin.lng);
      const destAddress = await getAddressFromCoords(destination.lat, destination.lng);

      const res = await createRideAction({
        clientUid: userId,
        clientName: userName,
        clientPhone: cleanPhone,
        origin: originAddress,
        destination: destAddress,
        vehicleType: "motocarro",
        passengerCount: 1,
        source: "web_form",
        estimatedFare,
        notes: notes.trim(),
      });

      if (res.success && res.id) {
        router.push(`/customer/viajes/${res.id}`);
      } else {
        setError(res.error || "Error al solicitar la carrera.");
        setLoading(false);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Ocurrió un error inesperado al solicitar el viaje.";
      setError(message);
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="h-[450px] w-full rounded-3xl overflow-hidden shadow-inner relative z-0 border-4 border-white">
        <MapContainer
          center={[origin.lat, origin.lng]}
          zoom={15}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapClickHandler onSelectDestination={setDestination} />

          <Marker
            position={[origin.lat, origin.lng]}
            icon={originIcon}
            draggable
            eventHandlers={originEventHandlers}
          >
            <Popup>Tu punto de recogida (puedes arrastrarlo)</Popup>
          </Marker>

          {destination && (
            <>
              <Marker position={[destination.lat, destination.lng]} icon={destinationIcon}>
                <Popup>Destino marcado</Popup>
              </Marker>
              <Polyline
                positions={[
                  [origin.lat, origin.lng],
                  [destination.lat, destination.lng],
                ]}
                pathOptions={{ color: "#0d9488", weight: 4, dashArray: "8, 8", opacity: 0.85 }}
              />
            </>
          )}

          <RecenterButton target={origin} />
        </MapContainer>

        {/* Instrucción superior */}
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-white/95 backdrop-blur px-4 py-2 rounded-full shadow-lg border border-ink/10 pointer-events-none w-11/12 max-w-sm">
          <p className="text-xs font-bold text-ink text-center">
            {usedFallbackOrigin
              ? "⚠️ GPS no detectado: arrastra el pin verde a tu ubicación"
              : destination
                ? "✅ Destino marcado (toca otro punto si deseas cambiarlo)"
                : "👆 Toca el mapa para marcar tu destino"}
          </p>
        </div>
      </div>

      <SurfaceCard className="p-6 rounded-[24px]">
        <div className="space-y-4 mb-6">
          {!userPhone && (
            <div>
              <label
                htmlFor="ride-phone"
                className="block text-xs font-bold text-ink/60 uppercase tracking-wider mb-2"
              >
                Tu celular de contacto *
              </label>
              <input
                id="ride-phone"
                type="tel"
                inputMode="tel"
                placeholder="Ej: 3001234567"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-ink/10 bg-white/50 text-sm focus:outline-none focus:ring-2 focus:ring-teal/30 transition-all placeholder:text-ink/30"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="ride-notes"
              className="block text-xs font-bold text-ink/60 uppercase tracking-wider mb-2"
            >
              Detalles de ubicación (Opcional)
            </label>
            <input
              id="ride-notes"
              type="text"
              placeholder="Ej: Casa azul de dos pisos, frente a la tienda..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-ink/10 bg-white/50 text-sm focus:outline-none focus:ring-2 focus:ring-teal/30 transition-all placeholder:text-ink/30"
            />
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-6 justify-between items-center pt-4 border-t border-ink/5">
          <div className="space-y-1 text-center md:text-left w-full md:w-auto">
            <p className="text-[10px] font-bold text-ink/40 uppercase tracking-widest">
              Resumen Estimado
            </p>
            {destination ? (
              <>
                <p className="text-lg font-black text-ink">
                  Distancia aprox.: {distance.toFixed(2)} km
                </p>
                <p className="text-3xl font-black text-coral">
                  ${estimatedFare.toLocaleString("es-CO")}{" "}
                  <span className="text-sm font-semibold text-coral/60">COP</span>
                </p>
              </>
            ) : (
              <p className="text-sm font-semibold text-ink/60">
                Marca tu destino en el mapa para calcular la tarifa.
              </p>
            )}
          </div>

          <Button
            type="button"
            onClick={handleRequestRide}
            disabled={!destination || loading}
            size="lg"
            className="w-full md:w-auto rounded-full font-bold tracking-wide py-6"
          >
            {loading ? "Procesando..." : "📍 Solicitar Vehículo"}
          </Button>
        </div>

        {error && (
          <p role="alert" className="text-red-500 text-xs text-center mt-4 font-bold">
            {error}
          </p>
        )}
      </SurfaceCard>
    </div>
  );
}
