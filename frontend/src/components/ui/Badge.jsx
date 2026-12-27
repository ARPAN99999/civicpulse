import { DEVICE_STATUS_META, PRIORITY_META, STATUS_META } from '../../lib/constants.js';

export default function Badge({ children, tone = 'slate', className = '', dot = false, color }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700 ring-slate-500/20',
    brand: 'bg-brand-50 text-brand-700 ring-brand-600/20',
    civic: 'bg-civic-50 text-civic-700 ring-civic-600/20',
    amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    sky: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    violet: 'bg-violet-50 text-violet-700 ring-violet-600/20',
    orange: 'bg-orange-50 text-orange-800 ring-orange-600/20',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        tones[tone] || tones.slate
      } ${className}`}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 rounded-full bg-current"
          style={color ? { backgroundColor: color } : undefined}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

export function StatusBadge({ status, className = '' }) {
  const meta = STATUS_META[status];
  if (!meta) return <Badge className={className}>{status}</Badge>;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.badge} ${className}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: meta.dot }}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  );
}

export function PriorityBadge({ priority, className = '' }) {
  const meta = PRIORITY_META[priority];
  if (!meta) return <Badge className={className}>{priority}</Badge>;
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.badge} ${className}`}
    >
      {meta.label}
    </span>
  );
}

export function DeviceStatusBadge({ status, className = '' }) {
  const meta = DEVICE_STATUS_META[status] || DEVICE_STATUS_META.offline;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.badge} ${className}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: meta.dot }}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  );
}
