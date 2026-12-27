import { useEffect, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { LocateFixed } from 'lucide-react';
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from '../../lib/constants.js';
import Button from '../ui/Button.jsx';
import { pickerPinIcon } from './pins.js';

function ClickHandler({ onPick }) {
  useMapEvents({
    click(event) {
      onPick({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

function Recenter({ value }) {
  const map = useMap();
  useEffect(() => {
    if (!value) return;
    const next = [Number(value.lat), Number(value.lng)];
    const current = map.getCenter();
    if (Math.abs(current.lat - next[0]) > 0.00005 || Math.abs(current.lng - next[1]) > 0.00005) {
      map.setView(next, Math.max(map.getZoom(), 14));
    }
  }, [value, map]);
  return null;
}

/**
 * Interactive location picker: click the map or drag the pin to choose
 * coordinates. No paid geocoding service is used.
 */
export default function LocationPicker({ value, onChange, height = 320 }) {
  const [geoError, setGeoError] = useState('');
  const [locating, setLocating] = useState(false);
  const position = value && Number.isFinite(value.lat) && Number.isFinite(value.lng)
    ? [value.lat, value.lng]
    : null;
  const center = position || DEFAULT_MAP_CENTER;

  const handleLocate = () => {
    setGeoError('');
    if (!('geolocation' in navigator)) {
      setGeoError('Location access is not supported by this browser. Click the map instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (result) => {
        setLocating(false);
        onChange({
          lat: Number(result.coords.latitude.toFixed(6)),
          lng: Number(result.coords.longitude.toFixed(6)),
        });
      },
      (error) => {
        setLocating(false);
        setGeoError(
          error.code === error.PERMISSION_DENIED
            ? 'Location permission was denied. Click the map to set the location manually.'
            : 'Could not determine your location. Click the map to set it manually.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Click anywhere on the map or drag the pin to mark the exact spot.
        </p>
        <Button variant="outline" size="sm" icon={LocateFixed} loading={locating} onClick={handleLocate}>
          Use my location
        </Button>
      </div>
      <div
        className="overflow-hidden rounded-xl border border-slate-200"
        style={{ height }}
      >
        <MapContainer
          center={center}
          zoom={position ? 14 : DEFAULT_MAP_ZOOM}
          scrollWheelZoom={false}
          className="h-full w-full"
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
          <ClickHandler onPick={onChange} />
          <Recenter value={value} />
          {position && (
            <Marker
              position={position}
              icon={pickerPinIcon()}
              draggable
              eventHandlers={{
                dragend: (event) => {
                  const latlng = event.target.getLatLng();
                  onChange({
                    lat: Number(latlng.lat.toFixed(6)),
                    lng: Number(latlng.lng.toFixed(6)),
                  });
                },
              }}
            />
          )}
        </MapContainer>
      </div>
      {geoError && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          {geoError}
        </p>
      )}
    </div>
  );
}
