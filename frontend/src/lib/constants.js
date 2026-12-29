export const ROLE_LABELS = {
  CITIZEN: 'Citizen',
  AUTHORITY: 'Authority officer',
  ADMIN: 'Administrator',
};

export const STATUS_META = {
  SUBMITTED: {
    label: 'Submitted',
    badge: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    dot: '#0ea5e9',
    soft: 'bg-sky-50 text-sky-700',
  },
  UNDER_REVIEW: {
    label: 'Under review',
    badge: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    dot: '#f59e0b',
    soft: 'bg-amber-50 text-amber-800',
  },
  IN_PROGRESS: {
    label: 'In progress',
    badge: 'bg-brand-50 text-brand-700 ring-brand-600/20',
    dot: '#254feb',
    soft: 'bg-brand-50 text-brand-700',
  },
  RESOLVED: {
    label: 'Resolved',
    badge: 'bg-civic-50 text-civic-700 ring-civic-600/20',
    dot: '#10b981',
    soft: 'bg-civic-50 text-civic-700',
  },
  VERIFIED: {
    label: 'Verified',
    badge: 'bg-emerald-100 text-emerald-900 ring-emerald-700/20',
    dot: '#047857',
    soft: 'bg-emerald-100 text-emerald-900',
  },
  REOPENED: {
    label: 'Reopened',
    badge: 'bg-orange-50 text-orange-800 ring-orange-600/20',
    dot: '#f97316',
    soft: 'bg-orange-50 text-orange-800',
  },
  REJECTED: {
    label: 'Rejected',
    badge: 'bg-slate-100 text-slate-600 ring-slate-500/20',
    dot: '#64748b',
    soft: 'bg-slate-100 text-slate-600',
  },
};

export const STATUS_ORDER = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'IN_PROGRESS',
  'RESOLVED',
  'VERIFIED',
  'REOPENED',
  'REJECTED',
];

export const STATUS_OPTIONS = STATUS_ORDER.map((value) => ({
  value,
  label: STATUS_META[value].label,
}));

export const PRIORITY_META = {
  LOW: { label: 'Low', badge: 'bg-slate-100 text-slate-600 ring-slate-500/20', color: '#64748b' },
  MEDIUM: { label: 'Medium', badge: 'bg-sky-50 text-sky-700 ring-sky-600/20', color: '#0ea5e9' },
  HIGH: { label: 'High', badge: 'bg-amber-50 text-amber-800 ring-amber-600/20', color: '#f59e0b' },
  URGENT: { label: 'Urgent', badge: 'bg-rose-50 text-rose-700 ring-rose-600/20', color: '#e11d48' },
};

export const PRIORITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((value) => ({
  value,
  label: PRIORITY_META[value].label,
}));

// Mirrors complaints/services.py ALLOWED_TRANSITIONS.
export const ALLOWED_TRANSITIONS = {
  SUBMITTED: ['UNDER_REVIEW', 'IN_PROGRESS', 'REJECTED'],
  UNDER_REVIEW: ['IN_PROGRESS', 'REJECTED'],
  IN_PROGRESS: ['RESOLVED', 'REJECTED'],
  REOPENED: ['UNDER_REVIEW', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'],
  RESOLVED: [],
  VERIFIED: [],
  REJECTED: [],
};

export function nextStatusOptions(status, role) {
  const base = ALLOWED_TRANSITIONS[status] || [];
  if (role === 'ADMIN' && status === 'RESOLVED') {
    return ['IN_PROGRESS', 'REOPENED'];
  }
  return base;
}

export const ASSIGNABLE_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS', 'REOPENED'];

export const DEVICE_TYPES = [
  { value: 'air_quality', label: 'Air quality' },
  { value: 'water_level', label: 'Water level' },
  { value: 'noise', label: 'Noise' },
  { value: 'temperature', label: 'Temperature' },
  { value: 'humidity', label: 'Humidity' },
  { value: 'weather', label: 'Weather' },
  { value: 'other', label: 'Other' },
];

export const DEVICE_STATUS_META = {
  online: { label: 'Online', badge: 'bg-civic-50 text-civic-700 ring-civic-600/20', dot: '#10b981' },
  offline: { label: 'Offline', badge: 'bg-slate-100 text-slate-600 ring-slate-500/20', dot: '#94a3b8' },
  maintenance: {
    label: 'Maintenance',
    badge: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    dot: '#f59e0b',
  },
};

export const SENSOR_PRESETS = [
  { value: 'aqi', label: 'Air quality (AQI)', unit: 'AQI', device_type: 'air_quality', min: 0, max: 300 },
  { value: 'pm25', label: 'PM2.5', unit: 'µg/m³', device_type: 'air_quality', min: 0, max: 250 },
  { value: 'water_level_cm', label: 'Water level', unit: 'cm', device_type: 'water_level', min: 0, max: 300 },
  { value: 'noise_db', label: 'Noise level', unit: 'dB', device_type: 'noise', min: 30, max: 120 },
  { value: 'temperature_c', label: 'Temperature', unit: '°C', device_type: 'temperature', min: -10, max: 50 },
  { value: 'humidity_pct', label: 'Humidity', unit: '%', device_type: 'humidity', min: 0, max: 100 },
  { value: 'rainfall_mm', label: 'Rainfall', unit: 'mm', device_type: 'weather', min: 0, max: 200 },
];

export const DEFAULT_MAP_CENTER = [22.5726, 88.3639];
export const DEFAULT_MAP_ZOOM = 12;

export const CHART_COLORS = [
  '#254feb',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#64748b',
  '#84cc16',
];

export const CATEGORY_COLOR_PRESETS = [
  '#F59E0B',
  '#EAB308',
  '#0EA5E9',
  '#2563EB',
  '#16A34A',
  '#DC2626',
  '#15803D',
  '#9333EA',
  '#64748B',
  '#6B7280',
  '#0D9488',
  '#DB2777',
];

export const CATEGORY_ICON_PRESETS = [
  'construction',
  'lightbulb',
  'droplets',
  'waves',
  'trash-2',
  'shield-alert',
  'trees',
  'volume-2',
  'wind',
  'clipboard-list',
  'traffic-cone',
  'zap',
  'building-2',
  'bug',
  'dog',
  'circle-alert',
  'map-pin',
];
