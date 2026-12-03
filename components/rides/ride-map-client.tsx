"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CarFront,
  LocateFixed,
  MapPin,
  Package,
  Search,
  Truck,
} from "lucide-react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useRouter } from "next/navigation";
import { createRideAction } from "@/lib/rides/ride-actions";
import { calculateDistanceKm } from "@/lib/rides/ride-service";
import {
  calculateDynamicOffers,
  isWithinCoverage,
  URABA_COVERAGE,
  type DynamicOffer,
} from "@/lib/rides/dynamic-offers";
import {
  CONTRACT_MODEL_LABELS,
  VEHICLE_CATEGORIES,
  type VehicleCategoryId,
} from "@/types/mobility";

export interface RideMapProps {
  userName: string;
  userPhone: string;
  initialVehicle?: VehicleCategoryId;
  initialDestination?: string;
}

type Coords = { lat: number; lng: number };
type SearchResult = { lat: number; lng: number; label: string };
type RouteData = { coordinates: [number, number][]; distanceKm: number; durationMinutes: number };

const NECOCLI_CENTER: Coords = { lat: 8.4239, lng: -76.7828 };
const RASTER_FALLBACK_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: "raster" as const,
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [{ id: "osm-raster", type: "raster" as const, source: "osm" }],
};

function createPinElement(color: string): HTMLDivElement {
  const element = document.createElement("div");
  element.style.cssText = `width:28px;height:28px;border-radius:9999px 9999px 9999px 0;background:${color};transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.35)`;
  return element;
}

function haversineDistanceKm(origin: Coords, destination: Coords): number {
  const earthRadiusKm = 6371;
  const latDelta = ((destination.lat - origin.lat) * Math.PI) / 180;
  const lngDelta = ((destination.lng - origin.lng) * Math.PI) / 180;
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos((origin.lat * Math.PI) / 180) *
      Math.cos((destination.lat * Math.PI) / 180) *
      Math.sin(lngDelta / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function straightRoute(origin: Coords, destination: Coords): RouteData {
  const distanceKm = haversineDistanceKm(origin, destination);
  return {
    coordinates: [
      [origin.lng, origin.lat],
      [destination.lng, destination.lat],
    ],
    distanceKm,
    durationMinutes: Math.max(1, Math.round((distanceKm / 35) * 60)),
  };
}

async function fetchOsrmRoute(origin: Coords, destination: Coords): Promise<RouteData> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`,
      { signal: controller.signal },
    );
    if (!response.ok) throw new Error(`OSRM HTTP ${response.status}`);
    const data = (await response.json()) as {
      routes?: Array<{ distance: number; duration: number; geometry?: { coordinates: [number, number][] } }>;
    };
    const route = data.routes?.[0];
    if (!route?.geometry?.coordinates?.length) throw new Error("OSRM no devolvió una ruta.");
    return {
      coordinates: route.geometry.coordinates,
      distanceKm: route.distance / 1000,
      durationMinutes: Math.max(1, Math.round(route.duration / 60)),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function getAddressFromCoords(lat: number, lng: number): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=es`,
      { signal: controller.signal },
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const road = data?.address?.road || data?.address?.pedestrian || "";
    const place =
      data?.address?.neighbourhood ||
      data?.address?.suburb ||
      data?.address?.village ||
      data?.address?.town ||
      "Necoclí";
    return `${road ? `${road}, ` : ""}${place} - GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  } catch (error: unknown) {
    console.warn("[TransPortal] Geocodificación omitida:", error);
    return `Necoclí - GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  } finally {
    clearTimeout(timeout);
  }
}

export default function RideMapClient({
  userName,
  userPhone,
  initialVehicle = "motocarro",
  initialDestination,
}: RideMapProps) {
  const router = useRouter();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const originMarkerRef = useRef<maplibregl.Marker | null>(null);
  const destinationMarkerRef = useRef<maplibregl.Marker | null>(null);
  const destinationInputRef = useRef<HTMLInputElement | null>(null);
  const offersRef = useRef<HTMLDivElement | null>(null);
  const mapTargetRef = useRef<"origin" | "destination" | null>(null);
  const [origin, setOrigin] = useState<Coords | null>(null);
  const [destination, setDestination] = useState<Coords | null>(null);
  const [originQuery, setOriginQuery] = useState("Necoclí centro");
  const [destinationQuery, setDestinationQuery] = useState("");
  const [originLabel, setOriginLabel] = useState("Necoclí centro");
  const [destinationName, setDestinationName] = useState("");
  const [originResults, setOriginResults] = useState<SearchResult[]>([]);
  const [destinationResults, setDestinationResults] = useState<SearchResult[]>([]);
  const [searchingPlace, setSearchingPlace] = useState<"origin" | "destination" | null>(null);
  const [mapTarget, setMapTarget] = useState<"origin" | "destination" | null>(null);
  const [usedFallbackOrigin, setUsedFallbackOrigin] = useState(false);
  const [notes, setNotes] = useState("");
  const [phoneInput, setPhoneInput] = useState(userPhone || "");
  const [route, setRoute] = useState<RouteData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [vehicle, setVehicle] = useState<VehicleCategoryId>(initialVehicle);
  const [passengers, setPassengers] = useState(1);
  const [leaseAccepted, setLeaseAccepted] = useState(false);
  const [gpsAttempt, setGpsAttempt] = useState(0);
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [customOffer, setCustomOffer] = useState("");
  const [serviceMode, setServiceMode] = useState<"urbano" | "vereda" | "domicilio" | "flete">("urbano");
  const [cargoType, setCargoType] = useState<"Liviana" | "Mercado" | "Trasteo / Mudanza">("Liviana");

  useEffect(() => {
    mapTargetRef.current = mapTarget;
  }, [mapTarget]);

  useEffect(() => {
    if (userPhone.replace(/\D/g, "").length !== 10) {
      const savedPhone = localStorage.getItem("transportal_user_phone") ?? "";
      if (savedPhone.replace(/\D/g, "").length === 10) setPhoneInput(savedPhone);
    }
  }, [userPhone]);

  useEffect(() => {
    let cancelled = false;
    const fallback = () => {
      if (!cancelled) {
        setOrigin(NECOCLI_CENTER);
        setOriginLabel("Necoclí centro");
        setOriginQuery("Necoclí centro");
        setUsedFallbackOrigin(true);
      }
    };
    if (!("geolocation" in navigator)) {
      fallback();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (cancelled) return;
        const coords = { lat: position.coords.latitude, lng: position.coords.longitude };
        setOrigin(coords);
        setOriginLabel("Mi ubicación actual");
        setOriginQuery("Mi ubicación actual");
        setUsedFallbackOrigin(false);
      },
      () => fallback(),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
    return () => {
      cancelled = true;
    };
  }, [gpsAttempt]);

  const hasOrigin = Boolean(origin);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: "https://tiles.openfreemap.org/styles/fiord",
      center: [NECOCLI_CENTER.lng, NECOCLI_CENTER.lat],
      zoom: 14,
    });
    let usingRasterFallback = false;
    map.on("error", (event) => {
      if (usingRasterFallback || !event.error) return;
      usingRasterFallback = true;
      map.setStyle(RASTER_FALLBACK_STYLE);
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("click", (event: maplibregl.MapMouseEvent) => {
      const currentMapTarget = mapTargetRef.current;
      if (!currentMapTarget) return;
      const coords = { lat: event.lngLat.lat, lng: event.lngLat.lng };
      if (currentMapTarget === "origin") {
        setOrigin(coords);
        setOriginLabel("Punto marcado en el mapa");
        setOriginQuery("Punto marcado en el mapa");
      } else {
        setDestination(coords);
        setDestinationName("Punto marcado en el mapa");
        setDestinationQuery("Punto marcado en el mapa");
      }
      setMapTarget(null);
    });
    const ensureRouteLayer = () => {
      if (map.getSource("ride-route")) return;
      map.addSource("ride-route", {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [] } },
      });
      map.addLayer({
        id: "ride-route-line",
        type: "line",
        source: "ride-route",
        paint: { "line-color": "#D4AF37", "line-width": 5, "line-opacity": 0.95 },
      });
    };
    map.on("load", () => {
      map.resize();
      ensureRouteLayer();
    });
    map.on("style.load", ensureRouteLayer);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [hasOrigin]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !origin) return;
    const updateMarkers = () => {
      originMarkerRef.current?.remove();
      destinationMarkerRef.current?.remove();
      originMarkerRef.current = new maplibregl.Marker({ element: createPinElement("#D4AF37"), draggable: true })
        .setLngLat([origin.lng, origin.lat])
        .addTo(map);
      originMarkerRef.current.on("dragend", () => {
        const point = originMarkerRef.current?.getLngLat();
        if (!point) return;
        setOrigin({ lat: point.lat, lng: point.lng });
        setOriginLabel("Punto de recogida ajustado");
        setOriginQuery("Punto de recogida ajustado");
        setUsedFallbackOrigin(false);
      });
      if (destination) {
        destinationMarkerRef.current = new maplibregl.Marker({ element: createPinElement("#ef4444") })
          .setLngLat([destination.lng, destination.lat])
          .addTo(map);
      }
      if (destination) {
        const bounds = new maplibregl.LngLatBounds([origin.lng, origin.lat], [origin.lng, origin.lat]);
        bounds.extend([destination.lng, destination.lat]);
        map.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: 700 });
      } else {
        map.flyTo({ center: [origin.lng, origin.lat], zoom: 15, duration: 500 });
      }
    };
    if (map.isStyleLoaded()) updateMarkers();
    else map.once("load", updateMarkers);
    return () => {
      originMarkerRef.current?.remove();
      destinationMarkerRef.current?.remove();
    };
  }, [origin, destination]);

  useEffect(() => {
    if (!origin || !destination) {
      setRoute(null);
      return;
    }
    let cancelled = false;
    setRoute(straightRoute(origin, destination));
    void fetchOsrmRoute(origin, destination)
      .then((nextRoute) => {
        if (!cancelled) setRoute(nextRoute);
      })
      .catch(() => {
        if (!cancelled) setRoute(straightRoute(origin, destination));
      });
    return () => {
      cancelled = true;
    };
  }, [origin, destination]);

  useEffect(() => {
    const source = mapRef.current?.getSource("ride-route") as GeoJSONSource | undefined;
    if (!route) return;
    const data = {
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates: route.coordinates },
    } as const;
    if (source) {
      source.setData(data);
    } else {
      mapRef.current?.once("load", () => {
        const loadedSource = mapRef.current?.getSource("ride-route") as GeoJSONSource | undefined;
        loadedSource?.setData(data);
      });
    }
  }, [route]);

  useEffect(() => {
    if (origin && destination) {
      window.requestAnimationFrame(() => {
        offersRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }, [origin, destination]);

  async function searchPlace(kind: "origin" | "destination") {
    const query = (kind === "origin" ? originQuery : destinationQuery).trim();
    if (!query) return;
    setSearchingPlace(kind);
    setError("");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const params = new URLSearchParams({
        format: "jsonv2",
        q: `${query}, Necoclí, Urabá, Antioquia, Colombia`,
        limit: "5",
        countrycodes: "co",
        viewbox: "-77.2,9.2,-76.2,7.7",
        bounded: "1",
      });
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("No se pudo buscar el lugar.");
      const results = (await response.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;
      const parsed = results.map((result) => ({
        lat: Number(result.lat),
        lng: Number(result.lon),
        label: result.display_name.split(",").slice(0, 3).join(", "),
      }));
      const first = parsed[0];
      if (first) {
        if (kind === "origin") {
          setOrigin(first);
          setOriginLabel(first.label);
          setOriginQuery(first.label);
        } else {
          setDestination(first);
          setDestinationName(first.label);
          setDestinationQuery(first.label);
        }
      }
      if (kind === "origin") setOriginResults(parsed);
      else setDestinationResults(parsed);
    } catch (searchError: unknown) {
      const message = searchError instanceof Error ? searchError.message : "";
      const isAbort =
        (searchError instanceof DOMException && searchError.name === "AbortError") ||
        /abort|aborted|signal is aborted/i.test(message);
      if (!isAbort) {
        setError(message || "No se pudo buscar el lugar.");
      }
    } finally {
      clearTimeout(timeout);
      setSearchingPlace(null);
    }
  }

  function choosePlace(kind: "origin" | "destination", result: SearchResult) {
    if (kind === "origin") {
      setOrigin({ lat: result.lat, lng: result.lng });
      setOriginLabel(result.label);
      setOriginQuery(result.label);
      setOriginResults([]);
    } else {
      setDestination({ lat: result.lat, lng: result.lng });
      setDestinationName(result.label);
      setDestinationQuery(result.label);
      setDestinationResults([]);
    }
    setMapTarget(null);
  }

  function selectQuickDestination(area: (typeof URABA_COVERAGE)[number]) {
    setDestination(area.center);
    setDestinationName(area.name);
    setDestinationQuery(area.name);
    setDestinationResults([]);
  }

  function focusDestinationInput() {
    destinationInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    destinationInputRef.current?.focus();
  }

  if (!origin) {
    return <div className="flex min-h-[420px] items-center justify-center bg-[#121316] text-xs font-black uppercase tracking-widest text-white/40">Obteniendo tu ubicación...</div>;
  }

  const category = VEHICLE_CATEGORIES[vehicle];
  const hasDestination = category.group === "micromovilidad" || Boolean(destination) || Boolean(initialDestination);
  const distance = destination ? (route?.distanceKm ?? calculateDistanceKm(origin, destination)) : 0;
  const offers = destination
    ? calculateDynamicOffers({ origin, destination, distanceKm: distance, destinationName })
    : [];
  const selectedOffer = offers.find((offer) => offer.id === selectedOfferId) ?? offers[0] ?? null;
  const withinCoverage = destination
    ? isWithinCoverage(destination.lat, destination.lng)
    : isWithinCoverage(origin.lat, origin.lng);
  const cleanPhone = phoneInput.replace(/\D/g, "");

  function handleSelectVehicle(next: VehicleCategoryId) {
    setVehicle(next);
    setPassengers((current) => Math.min(current, VEHICLE_CATEGORIES[next].suggestedCapacity));
  }

  async function handleRequestRide() {
    if (loading || !hasDestination) return;
    const currentOrigin = origin;
    if (!currentOrigin) return;
    if (cleanPhone.length !== 10) {
      setError("Ingresa un número de celular válido de 10 dígitos.");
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
    const offerPrice = selectedOffer ? Number(customOffer || selectedOffer.suggestedFare) : null;
    if (
      selectedOffer &&
      (offerPrice === null ||
        !Number.isInteger(offerPrice) ||
        offerPrice < selectedOffer.minOffer ||
        offerPrice > selectedOffer.maxOffer)
    ) {
      setError(`Ajusta tu oferta entre $${selectedOffer.minOffer.toLocaleString("es-CO")} y $${selectedOffer.maxOffer.toLocaleString("es-CO")}.`);
      return;
    }
    setLoading(true);
    setError("");
    localStorage.setItem("transportal_user_phone", cleanPhone);
    try {
      const originAddress = await getAddressFromCoords(currentOrigin.lat, currentOrigin.lng);
      const destinationAddress = destination
        ? await getAddressFromCoords(destination.lat, destination.lng)
        : initialDestination ?? "Necoclí";
      const response = await createRideAction({
        clientName: userName,
        clientPhone: cleanPhone,
        origin: originAddress,
        destination: destinationAddress,
        vehicleType: vehicle,
        passengerCount: passengers,
        source: "web_form",
        leaseAccepted: true,
        originCoords: currentOrigin,
        ...(destination ? { destinationCoords: destination } : {}),
        ...(offerPrice !== null ? { offerPrice } : {}),
        paymentMethod: "cash",
        notes: notes.trim(),
      });
      if (response.success) router.push(`/customer/viajes/${response.id}`);
      else {
        setError(response.error);
        setLoading(false);
      }
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo crear la solicitud.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen overflow-hidden bg-[#121316] text-white">
      <div className="relative z-0 isolate mt-0 w-full overflow-hidden map-dark-tiles">
        <div ref={mapContainerRef} className="h-[380px] w-full sm:h-[420px]" />
        <button
          type="button"
          aria-label="Mi ubicación"
          onClick={() => {
            setGpsAttempt((attempt) => attempt + 1);
            mapRef.current?.flyTo({ center: [origin.lng, origin.lat], zoom: 16, duration: 600 });
          }}
          className="absolute bottom-4 right-4 z-[1000] flex h-12 w-12 items-center justify-center rounded-full bg-[#121316] text-[#D4AF37] shadow-xl ring-1 ring-white/20 transition hover:bg-[#1c1e22]"
        >
          <LocateFixed className="h-5 w-5" />
        </button>
        <div className="absolute left-4 right-20 top-4 z-[1000] rounded-2xl bg-[#121316]/95 px-4 py-3 shadow-xl ring-1 ring-white/10">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#D4AF37]">Punto de recogida</p>
          <p className="truncate text-sm font-bold text-white">{originLabel}</p>
          {usedFallbackOrigin && <p className="mt-1 text-[10px] text-white/55">GPS no disponible · Necoclí centro</p>}
        </div>
        {mapTarget && (
          <div className="absolute bottom-4 left-4 right-4 z-[1000] rounded-2xl bg-[#D4AF37] px-4 py-3 text-center text-xs font-black text-black">
            Toca el mapa para marcar {mapTarget === "origin" ? "el origen" : "el destino"}
          </div>
        )}
      </div>
      <section className="relative mt-0 rounded-t-[32px] bg-[#121316] px-4 pb-8 pt-5 shadow-[0_-12px_30px_rgba(0,0,0,0.28)] sm:px-6">
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="mx-auto h-1 w-12 rounded-full bg-white/20" />
          <div className="space-y-1">
            <div className="flex w-full items-center gap-3 rounded-2xl bg-[#1c1e22] px-4 py-3.5 ring-1 ring-white/10 focus-within:ring-[#D4AF37]">
              <Search className="h-5 w-5 shrink-0 text-[#D4AF37]" />
              <input
                type="text"
                value={destinationQuery}
                onChange={(event) => setDestinationQuery(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && void searchPlace("destination")}
                placeholder="¿A dónde y por cuánto?"
                className="min-w-0 flex-1 bg-transparent text-base font-black text-white outline-none placeholder:text-white/75"
              />
              <button
                type="button"
                onClick={() => void searchPlace("destination")}
                aria-label="Buscar destino rápido"
                className="text-white/60 transition hover:text-[#D4AF37]"
              >
                {searchingPlace === "destination" ? "…" : <ArrowRight className="h-5 w-5" />}
              </button>
            </div>
            {destinationResults.length > 0 && (
              <div className="rounded-2xl bg-[#1c1e22] p-2 ring-1 ring-[#D4AF37]/40">
                {destinationResults.map((result) => (
                  <button
                    key={`quick-${result.lat}-${result.lng}`}
                    type="button"
                    onClick={() => choosePlace("destination", result)}
                    className="block w-full truncate rounded-xl px-3 py-2 text-left text-xs font-bold text-white/85 hover:bg-white/10"
                  >
                    {result.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-white/45">Inicio rápido</p>
              <span className="text-[10px] font-bold text-[#D4AF37]">TransPortal Necoclí</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: "urbano" as const, title: "Casco urbano Necoclí", subtitle: "Moto Taxi · Motocarro · Carro", icon: CarFront, vehicle: "motocarro" as VehicleCategoryId },
                { id: "vereda" as const, title: "De Necoclí a vereda o a municipio", subtitle: "Arboletes · Turbo · Apartadó", icon: MapPin, vehicle: "carro_turismo" as VehicleCategoryId },
                { id: "domicilio" as const, title: "Domicilio casco urbano", subtitle: "Paquetes en Necoclí", icon: Package, vehicle: "moto" as VehicleCategoryId },
                { id: "flete" as const, title: "Flete de Necoclí a veredas", subtitle: "Carga y mudanzas", icon: Truck, vehicle: "carro_turismo" as VehicleCategoryId },
              ].map(({ id, title, subtitle, icon: Icon, vehicle: nextVehicle }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setServiceMode(id);
                    handleSelectVehicle(nextVehicle);
                  }}
                  className={`rounded-2xl p-4 text-left transition ${serviceMode === id ? "bg-[#24262c] ring-2 ring-[#D4AF37]" : "bg-[#1c1e22] ring-1 ring-white/10 hover:ring-[#AA8C2C]"}`}
                >
                  <Icon className="mb-5 h-5 w-5 text-[#D4AF37]" />
                  <p className="text-sm font-black text-white">{title}</p>
                  <p className="mt-1 text-[10px] leading-4 text-white/50">{subtitle}</p>
                </button>
              ))}
            </div>
            {serviceMode === "vereda" && (
              <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#1c1e22] px-4 py-3 ring-1 ring-white/10">
                <span className="text-xs font-bold text-white/75">Pasajeros</span>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPassengers(count)}
                      className={`h-8 w-8 rounded-xl text-xs font-black ${passengers === count ? "bg-[#D4AF37] text-black" : "bg-white/10 text-white/70"}`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {serviceMode === "flete" && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(["Liviana", "Mercado", "Trasteo / Mudanza"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setCargoType(type);
                      setNotes(`Flete · Carga ${type}`);
                    }}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-black ${cargoType === type ? "bg-[#D4AF37] text-black" : "bg-[#1c1e22] text-white/70 ring-1 ring-white/10"}`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-white/45">Origen y destino</p>
            <div className="rounded-2xl bg-[#1c1e22] p-3 ring-1 ring-white/10">
              <p className="mb-1 text-[10px] font-black uppercase tracking-[0.18em] text-[#D4AF37]">{serviceMode === "domicilio" ? "PUNTO DE RECOGIDA DEL PAQUETE" : "ORIGEN"}</p>
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-full bg-[#D4AF37] shadow-[0_0_12px_#D4AF37]" />
                <input value={originQuery} onChange={(event) => setOriginQuery(event.target.value)} onKeyDown={(event) => event.key === "Enter" && void searchPlace("origin")} placeholder="Lugar de recogida (Origen)" className="min-w-0 flex-1 bg-transparent py-2 text-sm font-bold text-white outline-none placeholder:text-white/40" />
                <button type="button" onClick={() => void searchPlace("origin")} className="text-white/60 hover:text-[#F3E5AB]" aria-label="Buscar origen">
                  {searchingPlace === "origin" ? "…" : <Search className="h-4 w-4" />}
                </button>
              </div>
              {originResults.map((result) => (
                <button key={`${result.lat}-${result.lng}`} type="button" onClick={() => choosePlace("origin", result)} className="mt-1 block w-full truncate rounded-lg px-2 py-2 text-left text-xs text-white/75 hover:bg-white/10">{result.label}</button>
              ))}
              <button type="button" onClick={() => setMapTarget("origin")} className="mt-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-[#D4AF37]"><MapPin className="h-3 w-3" /> ELEGIR EN EL MAPA</button>
            </div>
            <div className="rounded-2xl bg-[#1c1e22] p-3 ring-1 ring-white/10">
              <p className="mb-1 text-[10px] font-black uppercase tracking-[0.18em] text-[#D4AF37]">{serviceMode === "domicilio" ? "PUNTO DE ENTREGA" : "DESTINO"}</p>
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-full bg-red-500 shadow-[0_0_12px_#ef4444]" />
                <input ref={destinationInputRef} value={destinationQuery} onChange={(event) => setDestinationQuery(event.target.value)} onKeyDown={(event) => event.key === "Enter" && void searchPlace("destination")} placeholder="Destino" className="min-w-0 flex-1 bg-transparent py-2 text-sm font-bold text-white outline-none placeholder:text-white/40" />
                <button type="button" onClick={() => void searchPlace("destination")} className="text-white/60 hover:text-[#F3E5AB]" aria-label="Buscar destino">
                  {searchingPlace === "destination" ? "…" : <Search className="h-4 w-4" />}
                </button>
              </div>
              {destinationResults.map((result) => (
                <button key={`${result.lat}-${result.lng}`} type="button" onClick={() => choosePlace("destination", result)} className="mt-1 block w-full truncate rounded-lg px-2 py-2 text-left text-xs text-white/75 hover:bg-white/10">{result.label}</button>
              ))}
              <button type="button" onClick={() => setMapTarget("destination")} className="mt-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-[#D4AF37]"><MapPin className="h-3 w-3" /> ELEGIR EN EL MAPA</button>
            </div>
            <div className="flex flex-wrap gap-2">
              {URABA_COVERAGE.map((area) => (
                <button key={area.name} type="button" onClick={() => selectQuickDestination(area)} className="rounded-full bg-[#1c1e22] px-3 py-2 text-[11px] font-bold text-white/65 ring-1 ring-white/10 hover:text-[#F3E5AB]">{area.name}</button>
              ))}
            </div>
          </div>

          {destination && (
            <div ref={offersRef} className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-black uppercase tracking-[0.18em] text-white/45">Oferta y confirmación</p>
                <span className={`rounded-full px-3 py-1 text-[10px] font-black ${withinCoverage ? "bg-[#D4AF37] text-black" : "bg-red-500 text-white"}`}>{withinCoverage ? "Cobertura activa" : "Fuera de cobertura"}</span>
              </div>
              {offers.map((offer: DynamicOffer) => (
                <button key={offer.id} type="button" onClick={() => { setSelectedOfferId(offer.id); setVehicle(offer.vehicleType as VehicleCategoryId); setCustomOffer(String(offer.suggestedFare)); }} className={`w-full rounded-2xl p-4 text-left ring-1 transition ${selectedOffer?.id === offer.id ? "bg-[#D4AF37] text-black ring-[#AA8C2C]" : "bg-[#1c1e22] text-white ring-white/10"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="font-black">{offer.label}</p><p className={`mt-1 text-[10px] font-bold ${selectedOffer?.id === offer.id ? "text-black/60" : "text-white/50"}`}>ETA {offer.etaMinutes} min · {offer.fareBand} · Demanda {offer.demandLevel}</p></div>
                    <p className="text-lg font-black">${offer.suggestedFare.toLocaleString("es-CO")}</p>
                  </div>
                  <p className={`mt-2 text-[10px] ${selectedOffer?.id === offer.id ? "text-black/60" : "text-white/45"}`}>Contraoferta: ${offer.minOffer.toLocaleString("es-CO")} – ${offer.maxOffer.toLocaleString("es-CO")}</p>
                </button>
              ))}
              {selectedOffer && (
                <label htmlFor="custom-offer" className="block text-xs font-black uppercase tracking-wider text-white/50">
                  Tu oferta
                  <input id="custom-offer" type="number" min={selectedOffer.minOffer} max={selectedOffer.maxOffer} step={100} value={customOffer || selectedOffer.suggestedFare} onChange={(event) => setCustomOffer(event.target.value)} className="mt-2 w-full rounded-2xl bg-[#1c1e22] px-4 py-3 text-lg font-black text-white outline-none ring-1 ring-white/10 focus:ring-[#AA8C2C]" />
                </label>
              )}
            </div>
          )}

          <div className="space-y-3">
            {cleanPhone.length !== 10 && <input id="ride-phone" type="tel" inputMode="tel" placeholder="Celular de contacto" value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} className="w-full rounded-2xl bg-[#1c1e22] px-4 py-3 text-sm font-bold text-white outline-none ring-1 ring-white/10 placeholder:text-white/40 focus:ring-[#AA8C2C]" />}
            <input id="ride-notes" type="text" placeholder={serviceMode === "domicilio" ? "¿Qué enviamos? (comida, llaves, paquete)" : serviceMode === "flete" ? "Describe la carga o mudanza" : "Nota para el conductor (opcional)"} value={notes} onChange={(event) => setNotes(event.target.value)} className="w-full rounded-2xl bg-[#1c1e22] px-4 py-3 text-sm text-white outline-none ring-1 ring-white/10 placeholder:text-white/40 focus:ring-[#AA8C2C]" />
            <p className="text-[11px] leading-4 text-white/50">El pago se acuerda y realiza directamente entre el turista y el conductor.</p>
            <label className="flex items-start gap-2 text-[11px] leading-4 text-white/55">
              <input type="checkbox" checked={leaseAccepted} onChange={(event) => setLeaseAccepted(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#D4AF37]" />
              <span>Acepto el contrato digital</span>
            </label>
            <details className="rounded-2xl border border-[#AA8C2C] bg-[#1c1e22] px-4 py-3 text-xs leading-5 text-white/70">
              <summary className="cursor-pointer font-black text-[#D4AF37]">
                Ver marco legal en Colombia (Contrato digital)
              </summary>
              <div className="mt-3 space-y-3">
                <p>
                  <strong className="text-white">Constitución Política de Colombia (Art. 333).</strong>{" "}
                  Reconoce la libertad económica, la libertad de empresa y la iniciativa privada dentro
                  de los límites del bien común, permitiendo la participación de particulares y aliados
                  independientes en actividades lícitas de movilidad.
                </p>
                <p>
                  <strong className="text-white">Código Civil (Arts. 1973 y siguientes) y Código de Comercio.</strong>{" "}
                  El servicio se instrumenta mediante contrato de arrendamiento de vehículo con
                  conductor y/o prestación de servicios de movilidad entre particulares, usuarios y
                  aliados independientes, con obligaciones de información, pago, cuidado y cumplimiento
                  de lo acordado.
                </p>
                <p>
                  <strong className="text-white">Ley 527 de 1999 y Decreto 2364 de 2012.</strong>{" "}
                  Los mensajes de datos, contratos electrónicos y mecanismos de firma electrónica o
                  digital son válidos jurídicamente y pueden ser utilizados como medios de prueba en
                  Colombia cuando permiten identificar a las partes y conservar la integridad del
                  acuerdo.
                </p>
                <p>
                  <strong className="text-white">Ley 1581 de 2012 y Decreto 1377 de 2013.</strong>{" "}
                  Los datos personales se tratan bajo principios de legalidad, finalidad, libertad,
                  seguridad, confidencialidad, acceso y circulación restringida. El usuario puede ejercer
                  sus derechos de consulta, actualización, rectificación y supresión conforme al régimen
                  de Habeas Data.
                </p>
                <p>
                  <strong className="text-white">Rol de TransPortal Necoclí.</strong>{" "}
                  TransPortal Necoclí opera como plataforma tecnológica de intermediación que conecta
                  usuarios con conductores y flotas verificados. La plataforma cobra una comisión
                  tecnológica del 10% por la gestión y conexión; la prestación material del servicio,
                  la idoneidad del vehículo, la conducción y las obligaciones directas frente al usuario
                  corresponden al aliado prestador del servicio.
                </p>
              </div>
            </details>
          </div>

          <button type="button" onClick={handleRequestRide} disabled={!hasDestination || !leaseAccepted || loading || searchingPlace !== null} className="w-full rounded-2xl bg-[#D4AF37] py-4 text-base font-black text-black transition hover:bg-[#F3E5AB] disabled:cursor-not-allowed disabled:opacity-40">
            {loading ? "Creando solicitud..." : "Crear solicitud"}
          </button>
          {error && <p role="alert" className="rounded-xl bg-red-500/15 px-3 py-2 text-center text-xs font-bold text-red-300">{error}</p>}
        </div>
      </section>
    </div>
  );
}
