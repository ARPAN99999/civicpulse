import L from 'leaflet';
import { STATUS_META } from '../../lib/constants.js';

const iconCache = new Map();

/**
 * Build a small teardrop pin as an inline SVG/HTML DivIcon (no external image
 * assets, so it works offline and with any bundler base path).
 */
export function createPinIcon(color) {
  const key = color || '#254feb';
  if (iconCache.has(key)) return iconCache.get(key);
  const icon = L.divIcon({
    className: 'civic-map-pin',
    html: `<div class="civic-map-pin-inner" style="background:${key}">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3.5"></circle>
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3"></path>
      </svg>
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -30],
  });
  iconCache.set(key, icon);
  return icon;
}

export function statusPinIcon(status) {
  const meta = STATUS_META[status];
  return createPinIcon(meta?.dot || '#254feb');
}

export function pickerPinIcon() {
  return createPinIcon('#1d3ed8');
}
