"use client";

import { useEffect } from "react";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { HIKE_DAYS, STOPS, type LatLng, type StopKey } from "@/data/trip";

export interface Focus {
  from: StopKey;
  to: StopKey;
}

const fullRoute: LatLng[] = [
  ...HIKE_DAYS.map((d) => STOPS[d.from].ll),
  STOPS[HIKE_DAYS[HIKE_DAYS.length - 1].to].ll,
];

function FlyTo({ focus }: { focus: Focus | null }) {
  const map = useMap();
  useEffect(() => {
    if (!focus) {
      map.fitBounds(L.latLngBounds(fullRoute).pad(0.12));
      return;
    }
    const a = STOPS[focus.from].ll;
    const b = STOPS[focus.to].ll;
    if (focus.from === focus.to) map.flyTo(a, 10, { duration: 0.6 });
    else map.flyToBounds(L.latLngBounds([a, b]).pad(0.5), { duration: 0.6, maxZoom: 12 });
  }, [focus, map]);
  return null;
}

export default function RouteMap({ focus }: { focus: Focus | null }) {
  const stopKeys = Array.from(new Set(HIKE_DAYS.flatMap((d) => [d.from, d.to])));
  const finish = HIKE_DAYS[HIKE_DAYS.length - 1].to;

  return (
    <MapContainer
      bounds={L.latLngBounds(fullRoute).pad(0.12)}
      scrollWheelZoom={false}
      className="h-[260px] w-full rounded-2xl border-4 border-white shadow-lg sm:h-[340px]"
      aria-label="Route map"
    >
      <TileLayer
        url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
        maxZoom={15}
        attribution="© OpenStreetMap, SRTM | © OpenTopoMap"
      />
      <Polyline positions={fullRoute} pathOptions={{ color: "#2f6b4f", weight: 3, opacity: 0.55, dashArray: "6 6" }} />
      {focus && (
        <Polyline
          positions={[STOPS[focus.from].ll, STOPS[focus.to].ll]}
          pathOptions={{ color: "#c9622f", weight: 5 }}
        />
      )}
      {stopKeys.map((k) => (
        <CircleMarker
          key={k}
          center={STOPS[k].ll}
          radius={6}
          pathOptions={{ color: "#fff", weight: 2, fillColor: k === finish ? "#c9622f" : "#2f6b4f", fillOpacity: 1 }}
        >
          <Tooltip>{STOPS[k].name}</Tooltip>
        </CircleMarker>
      ))}
      <FlyTo focus={focus} />
    </MapContainer>
  );
}
