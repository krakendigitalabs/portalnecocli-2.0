"use client";

import { useEffect, useRef } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

const driverIcon = L.divIcon({
  className: "custom-driver-pin",
  html: `
    <div style="
      width: 36px;
      height: 36px;
      border-radius: 9999px 9999px 9999px 0;
      background: #7c3aed;
      transform: rotate(-45deg);
      border: 3px solid #ffffff;
      box-shadow: 0 4px 10px rgba(0,0,0,0.3);
      display: flex;
      align-items: center;
      justify-content: center;
    ">
      <span style="transform: rotate(45deg); font-size: 16px; line-height: 1;">🛺</span>
    </div>
  `,
  iconSize: [36, 36],
  iconAnchor: [18, 36],
  popupAnchor: [0, -36],
});

function FollowDriver({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    if (isFirstRender.current) {
      map.setView([lat, lng], map.getZoom(), { animate: false });
      isFirstRender.current = false;
      return;
    }

    map.panTo([lat, lng], { animate: true, duration: 0.8 });
  }, [lat, lng, map]);

  return null;
}

export default function DriverTrackingMap({
  driverLat,
  driverLng,
  driverName,
  plate,
}: {
  driverLat: number;
  driverLng: number;
  driverName: string;
  plate: string;
}) {
  if (!Number.isFinite(driverLat) || !Number.isFinite(driverLng)) {
    return (
      <div className="h-[250px] w-full rounded-2xl bg-ink/5 flex items-center justify-center">
        <span className="text-ink/50 font-bold text-xs">Coordenadas GPS no disponibles</span>
      </div>
    );
  }

  return (
    <div className="h-[250px] w-full rounded-2xl overflow-hidden shadow-inner border-2 border-white relative z-0">
      <MapContainer
        center={[driverLat, driverLng]}
        zoom={16}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FollowDriver lat={driverLat} lng={driverLng} />
        <Marker position={[driverLat, driverLng]} icon={driverIcon}>
          <Popup>
            <p className="font-bold text-center m-0">{driverName}</p>
            <p className="text-xs text-center m-0 opacity-70">Placa: {plate}</p>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}
