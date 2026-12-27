import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, STATUS_META } from '../../lib/constants.js';
import { formatDate, timeAgo } from '../../lib/format.js';
import { StatusBadge } from '../ui/Badge.jsx';
import { statusPinIcon } from './pins.js';

function MapFocus({ complaints, focusId, center, zoom, markerRefs }) {
  const map = useMap();
  const lastCenter = useRef(null);

  useEffect(() => {
    if (!center) return;
    const key = `${center[0]},${center[1]}`;
    if (lastCenter.current === key) return;
    lastCenter.current = key;
    map.setView(center, zoom || map.getZoom());
  }, [center, zoom, map]);

  useEffect(() => {
    if (!focusId) return;
    const target = complaints.find((item) => String(item.id) === String(focusId));
    if (!target) return;
    const position = [Number(target.latitude), Number(target.longitude)];
    map.flyTo(position, Math.max(map.getZoom(), 15), { duration: 0.6 });
    const marker = markerRefs.current[String(target.id)];
    if (marker) {
      // Wait for the fly animation to get close before opening the popup.
      const timer = setTimeout(() => marker.openPopup(), 650);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [focusId, complaints, map, markerRefs]);

  return null;
}

/**
 * Read-only complaint map. Expects `complaints` with `id`, `complaint_id`,
 * `title`, `category`, `status`, `latitude`, `longitude`, `area`, `created_at`.
 */
export default function ComplaintMap({
  complaints = [],
  height = 420,
  center = DEFAULT_MAP_CENTER,
  zoom = DEFAULT_MAP_ZOOM,
  focusId = null,
  className = '',
  popupLinkBuilder = null,
}) {
  const markerRefs = useRef({});
  const validComplaints = useMemo(
    () =>
      complaints.filter(
        (item) =>
          item &&
          Number.isFinite(Number(item.latitude)) &&
          Number.isFinite(Number(item.longitude)),
      ),
    [complaints],
  );

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 ${className}`}
      style={height ? { height } : undefined}
    >
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom
        className="h-full w-full"
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <MapFocus
          complaints={validComplaints}
          focusId={focusId}
          center={center}
          zoom={zoom}
          markerRefs={markerRefs}
        />
        {validComplaints.map((item) => {
          const key = String(item.id);
          const position = [Number(item.latitude), Number(item.longitude)];
          const statusLabel = STATUS_META[item.status]?.label || item.status_display || item.status;
          return (
            <Marker
              key={key}
              position={position}
              icon={statusPinIcon(item.status)}
              ref={(marker) => {
                if (marker) markerRefs.current[key] = marker;
                else delete markerRefs.current[key];
              }}
            >
              <Popup>
                <div className="min-w-[200px] max-w-[260px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-500">
                      {item.complaint_id}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1.5 text-sm font-semibold leading-snug text-slate-900">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {item.category?.name || 'Uncategorised'}
                    {item.area ? ` · ${item.area}` : ''}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Reported {formatDate(item.created_at)}
                    {item.resolved_at ? ` · Resolved ${timeAgo(item.resolved_at)}` : ''}
                  </p>
                  {popupLinkBuilder && (
                    <a
                      href={popupLinkBuilder(item)}
                      className="mt-2 inline-block text-xs font-semibold text-brand-700 hover:underline"
                    >
                      View details →
                    </a>
                  )}
                  <span className="sr-only">{statusLabel}</span>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
