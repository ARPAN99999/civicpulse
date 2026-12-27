import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART_COLORS, PRIORITY_META, STATUS_META } from '../../lib/constants.js';
import { formatMeasurement, formatShortDate, truncate } from '../../lib/format.js';

const TOOLTIP_STYLE = {
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  boxShadow: '0 10px 30px -12px rgb(15 23 42 / 0.25)',
  fontSize: 12,
};

const AXIS_TICK = { fontSize: 11, fill: '#64748b' };

function ChartPlaceholder({ height = 240, label = 'No data to chart yet' }) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-sm text-slate-500"
      style={{ height }}
    >
      {label}
    </div>
  );
}

/** Created vs resolved complaints over time. */
export function TrendChart({ data = [], height = 260, emptyLabel }) {
  const hasData = data.some((item) => item.created > 0 || item.resolved > 0);
  if (!data.length || !hasData) {
    return <ChartPlaceholder height={height} label={emptyLabel || 'No complaint activity in this period yet'} />;
  }
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="createdFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#254feb" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#254feb" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="resolvedFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(value) => formatShortDate(value)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            minTickGap={28}
          />
          <YAxis
            allowDecimals={false}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={40}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            labelFormatter={(value) => formatShortDate(value)}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
          />
          <Area
            type="monotone"
            dataKey="created"
            name="Reported"
            stroke="#254feb"
            strokeWidth={2}
            fill="url(#createdFill)"
            activeDot={{ r: 4 }}
          />
          <Area
            type="monotone"
            dataKey="resolved"
            name="Resolved"
            stroke="#10b981"
            strokeWidth={2}
            fill="url(#resolvedFill)"
            activeDot={{ r: 4 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Complaint counts by status as a donut with a legend. */
export function StatusDonut({ data = [], height = 260 }) {
  const rows = data.filter((item) => item.count > 0);
  const total = rows.reduce((sum, item) => sum + item.count, 0);
  if (!rows.length || !total) {
    return <ChartPlaceholder height={height} label="No complaints to show yet" />;
  }
  return (
    <div className="flex flex-col items-center gap-2 sm:flex-row sm:gap-4">
      <div className="relative" style={{ width: '100%', height, maxWidth: 280, flexShrink: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={rows}
              dataKey="count"
              nameKey="label"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={2}
              strokeWidth={0}
            >
              {rows.map((item) => (
                <Cell key={item.status} fill={STATUS_META[item.status]?.dot || '#64748b'} />
              ))}
            </Pie>
            <Tooltip contentStyle={TOOLTIP_STYLE} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-slate-900">{total}</span>
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Total
          </span>
        </div>
      </div>
      <ul className="grid w-full grid-cols-1 gap-1.5 min-[380px]:grid-cols-2 sm:grid-cols-1">
        {data.map((item) => (
          <li key={item.status} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-2 text-slate-600">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: STATUS_META[item.status]?.dot || '#64748b' }}
                aria-hidden="true"
              />
              {item.label}
            </span>
            <span className="font-semibold text-slate-800">{item.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars for the busiest categories. */
export function CategoryBarChart({ data = [], height = 260 }) {
  const rows = data.filter((item) => item.count > 0).slice(0, 7);
  if (!rows.length) {
    return <ChartPlaceholder height={height} label="No categorised complaints yet" />;
  }
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 4, right: 24, left: 6, bottom: 4 }}
          barCategoryGap={10}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis
            type="category"
            dataKey="name"
            width={118}
            tick={{ fontSize: 11, fill: '#334155' }}
            tickFormatter={(value) => truncate(value, 16)}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#f8fafc' }} />
          <Bar dataKey="count" name="Complaints" radius={[0, 6, 6, 0]} barSize={16}>
            {rows.map((item, index) => (
              <Cell key={item.category_id || item.name} fill={item.color || CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Time-series chart for IoT sensor readings.
 * `data` should be ordered oldest -> newest and contain `{ time, fullTime, value }`.
 */
export function ReadingChart({
  data = [],
  unit = '',
  alertMin = null,
  alertMax = null,
  height = 280,
  emptyLabel = 'No simulated readings received in this period yet',
}) {
  if (!data.length) {
    return <ChartPlaceholder height={height} label={emptyLabel} />;
  }
  const hasMin = alertMin !== null && alertMin !== undefined;
  const hasMax = alertMax !== null && alertMax !== undefined;
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 16, right: 20, left: -6, bottom: 0 }}>
          <defs>
            <linearGradient id="readingFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#254feb" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#254feb" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="time"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            minTickGap={36}
          />
          <YAxis
            domain={['auto', 'auto']}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={54}
            tickFormatter={(value) => (unit ? `${value} ${unit}` : String(value))}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
            formatter={(value) => [formatMeasurement(value, unit), 'Reading']}
          />
          {hasMax && (
            <ReferenceLine
              y={alertMax}
              stroke="#e11d48"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: `Max ${alertMax}${unit ? ` ${unit}` : ''}`,
                position: 'insideTopRight',
                fill: '#be123c',
                fontSize: 11,
              }}
            />
          )}
          {hasMin && (
            <ReferenceLine
              y={alertMin}
              stroke="#d97706"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: `Min ${alertMin}${unit ? ` ${unit}` : ''}`,
                position: 'insideBottomRight',
                fill: '#b45309',
                fontSize: 11,
              }}
            />
          )}
          <Area
            type="monotone"
            dataKey="value"
            name="Reading"
            stroke="#254feb"
            strokeWidth={2}
            fill="url(#readingFill)"
            dot={data.length <= 30 ? { r: 2.5, strokeWidth: 0, fill: '#254feb' } : false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Vertical bars showing workload by priority. */
export function PriorityBarChart({ data = [], height = 220 }) {
  const rows = data.filter((item) => item.count > 0);
  if (!rows.length) {
    return <ChartPlaceholder height={height} label="No complaints to show yet" />;
  }
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} width={40} />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#f8fafc' }} />
          <Bar dataKey="count" name="Complaints" radius={[6, 6, 0, 0]} barSize={34}>
            {data.map((item) => (
              <Cell key={item.priority} fill={PRIORITY_META[item.priority]?.color || '#64748b'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
