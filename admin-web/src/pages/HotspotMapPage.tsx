import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import { api, type HotspotTaluka } from "../lib/api";

interface HotspotMapPageProps {
  token: string;
}

export function HotspotMapPage({ token }: HotspotMapPageProps) {
  const [talukas, setTalukas] = useState<HotspotTaluka[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const data = await api.getHotspots(token);
        if (active) setTalukas(data);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return <div className="text-xs text-slate-500">Loading 16-taluka Nanded GIS map...</div>;
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="p-3 bg-white border border-slate-200 rounded text-slate-600">
        <span className="font-semibold text-slate-900">Privacy-Safe GIS Hotspot Map:</span>{" "}
        Sensitive and <span className="font-mono">identity_hiding</span> tickets are aggregated
        strictly at taluka-centroid level. Precise civic pins are plotted only for non-sensitive
        infrastructure reports.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded overflow-hidden h-[460px]">
          <MapContainer
            center={[19.1383, 77.45]}
            zoom={9}
            scrollWheelZoom={true}
            className="h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {talukas.map((t) => {
              const radius = Math.min(26, 8 + t.live_count * 3 + Math.round(t.historical_count / 12));
              const hasAlert = t.escalated_count > 0 || t.sensitive_count > 0;
              return (
                <CircleMarker
                  key={t.taluka}
                  center={[t.lat, t.lng]}
                  radius={radius}
                  pathOptions={{
                    color: hasAlert ? "#e11d48" : "#059669",
                    fillColor: hasAlert ? "#fb7185" : "#34d399",
                    fillOpacity: 0.45,
                  }}
                >
                  <Popup>
                    <div className="text-xs space-y-1">
                      <div className="font-bold">{t.taluka} Taluka</div>
                      <div>Historical (800 CSV): {t.historical_count}</div>
                      <div>Live Submissions: {t.live_count}</div>
                      <div>Sensitive (Aggregated): {t.sensitive_count}</div>
                      <div>SLA Escalated: {t.escalated_count}</div>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}

            {talukas.flatMap((t) =>
              t.civic_pins.map((pin) => (
                <CircleMarker
                  key={pin.grievance_id}
                  center={[pin.lat, pin.lng]}
                  radius={5}
                  pathOptions={{
                    color: "#0f172a",
                    fillColor: "#0284c7",
                    fillOpacity: 0.9,
                  }}
                >
                  <Popup>
                    <div className="text-xs space-y-1">
                      <div className="font-mono font-bold">{pin.grievance_id}</div>
                      <div>
                        {pin.category_id} · {pin.locality}
                      </div>
                      <div>Status: {pin.status}</div>
                    </div>
                  </Popup>
                </CircleMarker>
              ))
            )}
          </MapContainer>
        </div>

        <div className="bg-white border border-slate-200 rounded p-3 overflow-y-auto max-h-[460px]">
          <h3 className="font-semibold text-slate-900 mb-2">Nanded 16-Taluka Breakdown</h3>
          <div className="divide-y divide-slate-100">
            {talukas.map((t) => (
              <div key={t.taluka} className="py-2 flex items-center justify-between">
                <div>
                  <div className="font-medium text-slate-800">{t.taluka}</div>
                  <div className="text-[11px] text-slate-500">
                    Hist: {t.historical_count} · Live: {t.live_count}
                  </div>
                </div>
                <div className="text-right text-[11px]">
                  {t.sensitive_count > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 mr-1">
                      {t.sensitive_count} Sens
                    </span>
                  )}
                  {t.escalated_count > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      {t.escalated_count} SLA
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
