"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  Marker,
  Circle,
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
import { calculateDistanceKm, resolveBaseFare } from "@/lib/rides/ride-service";
import {
  calculateDynamicOffers,
  isWithinCoverage,
  URABA_COVERAGE,
  type DynamicOffer,
} from "@/lib/rides/dynamic-offers";
import {
  CONTRACT_MODEL_LABELS,
  MAX_RENTAL_HOURS,
  VEHICLE_CATEGORIES,
  VEHICLE_CATEGORY_IDS,
  type VehicleCategoryId,
} from "@/types/mobility";

export interface RideMapProps {
  userName: string;
  userPhone: string;
  initialVehicle?: VehicleCategoryId;
  /** Destino del tarifario oficial (ej. "mirador") para estimar sin marcar el mapa. */
  initialDestination?: string;
}

interface Coords {
  lat: number;
  lng: number;
}

const NECOCLI_CENTER: Coords = { lat: 8.4239, lng: -76.7828 };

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

function RecenterButton({ target, onLocate }: { target: Coords; onLocate: () => void }) {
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
      onClick={() => {
        onLocate();
        map.flyTo([target.lat, target.lng], 16, { duration: 0.6 });
      }}
      className="absolute bottom-4 right-4 z-[1000] bg-white/95 hover:bg-white text-ink text-xs font-bold px-3 py-2 rounded-full shadow-md border border-ink/10 transition-colors cursor-pointer"
    >
      📍 Mi ubicación
    </button>
  );
}

export default function RideMapClient({
  userName,
  userPhone,
  initialVehicle = "motocarro",
  initialDestination,
}: RideMapProps) {
  const router = useRouter();
  const [origin, setOrigin] = useState<Coords | null>(null);
  const [usedFallbackOrigin, setUsedFallbackOrigin] = useState(false);
  const [destination, setDestination] = useState<Coords | null>(null);
  const [notes, setNotes] = useState("");
  const [phoneInput, setPhoneInput] = useState(userPhone || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [vehicle, setVehicle] = useState<VehicleCategoryId>(initialVehicle);
  const [passengers, setPassengers] = useState(1);
  const [rentalHours, setRentalHours] = useState(1);
  const [leaseAccepted, setLeaseAccepted] = useState(false);
  const [gpsAttempt, setGpsAttempt] = useState(0);
  const [destinationName, setDestinationName] = useState("");
  const [destinationQuery, setDestinationQuery] = useState("");
  const [searchingDestination, setSearchingDestination] = useState(false);
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [customOffer, setCustomOffer] = useState("");

  // biome-ignore lint/correctness/useExhaustiveDependencies: gpsAttempt re-ejecuta la geolocalización al reintentar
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
  }, [gpsAttempt]);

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

  async function searchDestination(event: React.FormEvent) {
    event.preventDefault();
    const query = destinationQuery.trim();
    if (!query) return;
    setSearchingDestination(true);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const params = new URLSearchParams({
        format: "jsonv2",
        q: `${query}, Urabá, Antioquia, Colombia`,
        limit: "1",
        countrycodes: "co",
        viewbox: "-77.2,9.2,-76.2,7.7",
        bounded: "1",
      });
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!response.ok) throw new Error("No se pudo buscar el destino.");
      const results = (await response.json()) as Array<{ lat: string; lon: string; display_name: string }>;
      const result = results[0];
      if (!result) throw new Error("No encontramos ese destino dentro de Urabá.");
      setDestination({ lat: Number(result.lat), lng: Number(result.lon) });
      setDestinationName(result.display_name.split(",").slice(0, 2).join(", "));
    } catch (searchError: unknown) {
      setError(searchError instanceof Error ? searchError.message : "No se pudo buscar el destino.");
    } finally {
      setSearchingDestination(false);
    }
  }

  function selectQuickDestination(area: (typeof URABA_COVERAGE)[number]) {
    setDestination(area.center);
    setDestinationName(area.name);
    setDestinationQuery(area.name);
  }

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

  const category = VEHICLE_CATEGORIES[vehicle];
  const isRental = category.group === "micromovilidad";
  const hasDestination = isRental || Boolean(destination) || Boolean(initialDestination);
  const distance = destination ? calculateDistanceKm(origin, destination) : 0;
  const offers = destination
    ? calculateDynamicOffers({
        origin,
        destination,
        distanceKm: distance,
        destinationName,
      })
    : [];
  const selectedOffer =
    offers.find((offer) => offer.id === selectedOfferId) ?? offers[0] ?? null;
  const withinCoverage = destination
    ? isWithinCoverage(destination.lat, destination.lng)
    : isWithinCoverage(origin.lat, origin.lng);
  const estimatedFare = hasDestination
    ? resolveBaseFare({
        destination: initialDestination ?? "",
        vehicleType: vehicle,
        rentalHours,
        originCoords: origin,
        destinationCoords: destination ?? undefined,
      }).basePrice
    : 0;
  const cleanPhone = phoneInput.replace(/\D/g, "");

  function handleSelectVehicle(next: VehicleCategoryId) {
    setVehicle(next);
    setPassengers((current) => Math.min(current, VEHICLE_CATEGORIES[next].suggestedCapacity));
  }

  async function handleRequestRide() {
    if (!origin || !hasDestination || loading) return;

    if (cleanPhone.length < 7) {
      setError("Ingresa un número de celular válido para que el conductor pueda contactarte.");
      return;
    }

    if (!leaseAccepted) {
      setError("Debes aceptar el contrato digital para continuar.");
      return;
    }
    if (destination && !withinCoverage) {
      setError("Este destino está fuera del área operativa de TransPortal Necoclí.");
      return;
    }
    const offerPrice = selectedOffer
      ? Number(customOffer || selectedOffer.suggestedFare)
      : null;
    if (
      selectedOffer &&
      offerPrice !== null &&
      (!Number.isInteger(offerPrice) ||
        offerPrice < selectedOffer.minOffer ||
        offerPrice > selectedOffer.maxOffer)
    ) {
      setError(
        `Ajusta tu oferta entre $${selectedOffer.minOffer.toLocaleString("es-CO")} y $${selectedOffer.maxOffer.toLocaleString("es-CO")}.`,
      );
      return;
    }

    setLoading(true);
    setError("");

    try {
      const originAddress = await getAddressFromCoords(origin.lat, origin.lng);
      const destAddress = destination
        ? await getAddressFromCoords(destination.lat, destination.lng)
        : isRental
          ? "Alquiler en Necoclí"
          : (initialDestination ?? "Necoclí");

      const res = await createRideAction({
        clientName: userName,
        clientPhone: cleanPhone,
        origin: originAddress,
        destination: destAddress,
        vehicleType: vehicle,
        passengerCount: passengers,
        source: "web_form",
        leaseAccepted,
        ...(isRental ? { rentalHours } : {}),
        originCoords: origin,
        ...(destination ? { destinationCoords: destination } : {}),
        ...(offerPrice !== null ? { offerPrice } : {}),
        notes: notes.trim(),
      });

      if (res.success) {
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
        <form
          onSubmit={searchDestination}
          className="absolute left-4 right-4 top-4 z-[1000] flex gap-2 rounded-2xl bg-white/95 p-2 shadow-lg backdrop-blur"
        >
          <input
            value={destinationQuery}
            onChange={(event) => setDestinationQuery(event.target.value)}
            placeholder="¿A dónde vamos?"
            aria-label="Destino"
            className="min-w-0 flex-1 rounded-xl border border-ink/10 px-3 py-2 text-sm text-ink outline-none focus:border-teal"
          />
          <Button type="submit" size="md" disabled={searchingDestination}>
            {searchingDestination ? "..." : "Buscar"}
          </Button>
        </form>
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
          {URABA_COVERAGE.map((area) => (
            <Circle
              key={area.name}
              center={[area.center.lat, area.center.lng]}
              radius={area.radiusKm * 1000}
              pathOptions={{ color: area.color, fillColor: area.color, fillOpacity: 0.08, weight: 1 }}
            >
              <Popup>{area.name}: zona de cobertura TransPortal</Popup>
            </Circle>
          ))}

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

          <RecenterButton target={origin} onLocate={() => setGpsAttempt((attempt) => attempt + 1)} />
        </MapContainer>

        {/* Instrucción superior */}
        <div className="absolute bottom-4 left-4 right-4 z-[1000] bg-white/95 backdrop-blur px-4 py-2 rounded-full shadow-lg border border-ink/10 pointer-events-none text-center">
          <p className="text-xs font-bold text-ink text-center">
            {usedFallbackOrigin
              ? "⚠️ GPS no detectado: arrastra el pin verde a tu ubicación"
              : destination
                ? "✅ Destino marcado (toca otro punto si deseas cambiarlo)"
                : "👆 Toca el mapa para marcar tu destino"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {URABA_COVERAGE.map((area) => (
          <button
            key={area.name}
            type="button"
            onClick={() => selectQuickDestination(area)}
            className="rounded-full border border-ink/10 bg-white px-3 py-2 text-xs font-bold text-ink/70 hover:border-teal hover:text-teal"
          >
            {area.name}
          </button>
        ))}
      </div>

      {destination && (
        <SurfaceCard className="rounded-[24px] border border-teal/15 bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-teal">Ofertas disponibles</p>
              <p className="text-sm text-ink/60">{destinationName || "Destino seleccionado"} · {distance.toFixed(1)} km</p>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${withinCoverage ? "bg-teal/10 text-teal" : "bg-red-50 text-red-600"}`}>
              {withinCoverage ? "Dentro de cobertura" : "Fuera de cobertura"}
            </span>
          </div>
          {!withinCoverage && (
            <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
              Este punto está fuera del área de trabajo de Necoclí, Arboletes, Turbo y Apartadó.
            </p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {offers.map((offer: DynamicOffer) => (
              <button
                key={offer.id}
                type="button"
                onClick={() => {
                  setSelectedOfferId(offer.id);
                  setVehicle(offer.vehicleType as VehicleCategoryId);
                  setCustomOffer(String(offer.suggestedFare));
                }}
                className={`rounded-2xl border p-4 text-left transition ${
                  selectedOffer?.id === offer.id ? "border-teal bg-teal/5" : "border-ink/10 bg-white hover:border-teal/40"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-ink">{offer.label}</span>
                  <span className="text-xs font-bold text-teal">{offer.etaMinutes} min</span>
                </div>
                <p className="mt-1 text-xs text-ink/55">{offer.fareBand} · Demanda {offer.demandLevel}</p>
                <p className="mt-3 text-xl font-black text-coral">${offer.suggestedFare.toLocaleString("es-CO")}</p>
                <p className="text-xs text-ink/55">Contraoferta: ${offer.minOffer.toLocaleString("es-CO")} – ${offer.maxOffer.toLocaleString("es-CO")}</p>
              </button>
            ))}
          </div>
          {selectedOffer && (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
              <label htmlFor="custom-offer" className="flex-1 text-xs font-bold uppercase tracking-wider text-ink/60">
                Tu oferta (COP)
                <input
                  id="custom-offer"
                  type="number"
                  min={selectedOffer.minOffer}
                  max={selectedOffer.maxOffer}
                  step={100}
                  value={customOffer || selectedOffer.suggestedFare}
                  onChange={(event) => setCustomOffer(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-ink/10 px-3 py-3 text-sm text-ink"
                />
              </label>
              <p className="rounded-xl bg-sand px-4 py-3 text-xs text-ink/60">
                Acepta la sugerida o ajusta dentro del rango seguro.
              </p>
            </div>
          )}
        </SurfaceCard>
      )}

      <SurfaceCard className="p-6 rounded-[24px]">
        {usedFallbackOrigin && (
          <button
            type="button"
            onClick={() => setGpsAttempt((n) => n + 1)}
            className="mb-4 text-xs font-bold text-teal underline"
          >
            Reintentar GPS
          </button>
        )}

        <div className="mb-6">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink/60">
            Tipo de vehículo
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {VEHICLE_CATEGORY_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === vehicle}
                onClick={() => handleSelectVehicle(id)}
                className={`rounded-xl border px-3 py-3 text-left text-xs font-bold transition-all ${
                  id === vehicle
                    ? "border-teal bg-teal/10 text-ink"
                    : "border-ink/10 bg-white text-ink/70 hover:border-teal/40"
                }`}
              >
                {VEHICLE_CATEGORIES[id].label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-ink/50">{category.description}</p>
        </div>

        <div className="space-y-4 mb-6">
          {category.suggestedCapacity > 1 && (
            <div>
              <label
                htmlFor="ride-passengers"
                className="block text-xs font-bold text-ink/60 uppercase tracking-wider mb-2"
              >
                Pasajeros (máx. {category.suggestedCapacity})
              </label>
              <input
                id="ride-passengers"
                type="number"
                min={1}
                max={category.suggestedCapacity}
                value={passengers}
                onChange={(e) =>
                  setPassengers(
                    Math.min(category.suggestedCapacity, Math.max(1, Number(e.target.value) || 1)),
                  )
                }
                className="w-full px-4 py-3 rounded-xl border border-ink/10 bg-white/50 text-sm focus:outline-none focus:ring-2 focus:ring-teal/30"
              />
            </div>
          )}

          {isRental && (
            <div>
              <label
                htmlFor="ride-hours"
                className="block text-xs font-bold text-ink/60 uppercase tracking-wider mb-2"
              >
                Horas de alquiler (máx. {MAX_RENTAL_HOURS})
              </label>
              <input
                id="ride-hours"
                type="number"
                min={1}
                max={MAX_RENTAL_HOURS}
                value={rentalHours}
                onChange={(e) =>
                  setRentalHours(
                    Math.min(
                      MAX_RENTAL_HOURS,
                      Math.max(1, Math.round(Number(e.target.value)) || 1),
                    ),
                  )
                }
                className="w-full px-4 py-3 rounded-xl border border-ink/10 bg-white/50 text-sm focus:outline-none focus:ring-2 focus:ring-teal/30"
              />
            </div>
          )}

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

        <label className="mb-6 flex items-start gap-3 rounded-xl border border-ink/10 bg-white/60 p-4 text-xs text-ink/70">
          <input
            type="checkbox"
            checked={leaseAccepted}
            onChange={(e) => setLeaseAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-teal"
          />
          <span>
            Acepto el <strong>{CONTRACT_MODEL_LABELS[category.contractModel]}</strong>, la comisión
            del 10% del portal y que el servicio se presta por el aliado verificado que lo acepte.
          </span>
        </label>

        <div className="flex flex-col md:flex-row gap-6 justify-between items-center pt-4 border-t border-ink/5">
          <div className="space-y-1 text-center md:text-left w-full md:w-auto">
            <p className="text-[10px] font-bold text-ink/40 uppercase tracking-widest">
              Resumen Estimado
            </p>
            {hasDestination ? (
              <>
                {destination && (
                  <p className="text-lg font-black text-ink">
                    Distancia aprox.: {distance.toFixed(2)} km
                  </p>
                )}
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
            disabled={!hasDestination || !leaseAccepted || loading}
            size="lg"
            className="w-full md:w-auto rounded-full font-bold tracking-wide py-6"
          >
            {loading ? "Procesando..." : isRental ? "Solicitar alquiler" : "Solicitar vehículo"}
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
