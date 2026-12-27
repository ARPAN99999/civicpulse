import {
  Bug,
  Building2,
  CircleAlert,
  ClipboardList,
  Construction,
  Dog,
  Droplets,
  Lightbulb,
  MapPin,
  ShieldAlert,
  TrafficCone,
  Trash2,
  Trees,
  Volume2,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';

// Mirrors CATEGORY_ICON_PRESETS in lib/constants.js. Category.icon stores a
// Lucide icon name so administrators can tailor categories without code.
const ICONS = {
  construction: Construction,
  lightbulb: Lightbulb,
  droplets: Droplets,
  waves: Waves,
  'trash-2': Trash2,
  'shield-alert': ShieldAlert,
  trees: Trees,
  'volume-2': Volume2,
  wind: Wind,
  'clipboard-list': ClipboardList,
  'traffic-cone': TrafficCone,
  zap: Zap,
  'building-2': Building2,
  bug: Bug,
  dog: Dog,
  'circle-alert': CircleAlert,
  'map-pin': MapPin,
};

export function getCategoryIcon(name) {
  return ICONS[name] || ClipboardList;
}

export default function CategoryIcon({ name, className = 'h-4 w-4' }) {
  const Icon = getCategoryIcon(name);
  return <Icon className={className} aria-hidden="true" />;
}
