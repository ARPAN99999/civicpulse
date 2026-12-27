import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BellRing,
  Building2,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  Clock,
  Cpu,
  FilePlus2,
  FileText,
  MapPin,
  PlusCircle,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import api, { getErrorMessage, toQuery } from '../../lib/api.js';
import { formatDate, formatHours, formatNumber, timeAgo, truncate } from '../../lib/format.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { buttonStyles } from '../../components/ui/Button.jsx';
import Button from '../../components/ui/Button.jsx';
import Card, { CardHeader } from '../../components/ui/Card.jsx';
import Badge, { PriorityBadge, StatusBadge } from '../../components/ui/Badge.jsx';
import { Select } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import {
  CategoryBarChart,
  PriorityBarChart,
  StatusDonut,
  TrendChart,
} from '../../components/charts/Charts.jsx';

const RANGE_OPTIONS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
];

function KpiCard({ label, value, hint, icon: Icon, tone = 'brand' }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700',
    amber: 'bg-amber-50 text-amber-700',
    civic: 'bg-civic-50 text-civic-700',
    sky: 'bg-sky-50 text-sky-700',
    slate: 'bg-slate-100 text-slate-700',
    rose: 'bg-rose-50 text-rose-700',
  };
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {value}
          </p>
          {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
        </div>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone] || tones.brand}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
    </Card>
  );
}

function RecentComplaints({ items, role }) {
  if (!items.length) {
    return (
      <EmptyState
        icon={ClipboardList}
        title={role === 'CITIZEN' ? 'You have not reported any issues yet' : 'No complaints in your queue yet'}
        description={
          role === 'CITIZEN'
            ? 'Spotted a pothole, leak or broken streetlight? Report it and track it to resolution.'
            : 'New complaints will appear here as citizens submit them.'
        }
        action={
          role === 'CITIZEN' ? (
            <Link to="/app/complaints/new" className={buttonStyles({ variant: 'primary', size: 'sm' })}>
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Report an issue
            </Link>
          ) : null
        }
        className="border-0 bg-transparent"
      />
    );
  }

  return (
    <ul className="divide-y divide-slate-100">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            to={`/app/complaints/${item.complaint_id}`}
            className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50 sm:flex-row sm:items-center"
          >
            {item.photo ? (
              <img
                src={item.photo}
                alt=""
                className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-slate-200"
                loading="lazy"
              />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-semibold text-slate-500">
                  {item.complaint_id}
                </span>
                <StatusBadge status={item.status} />
                <PriorityBadge priority={item.priority} />
              </div>
              <p className="mt-1 truncate text-sm font-semibold text-slate-900">{item.title}</p>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {item.category?.name || 'Uncategorised'}
                {item.area ? ` · ${item.area}` : ''}
                {item.department?.name ? ` · ${item.department.name}` : ' · Unassigned'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
              <span className="text-xs text-slate-500">{timeAgo(item.created_at)}</span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                View <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function DashboardPage() {
  const { user, role } = useAuth();
  const [days, setDays] = useState('30');
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');
  const [recent, setRecent] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [departments, setDepartments] = useState([]);
  const [areas, setAreas] = useState([]);
  const [iotStats, setIotStats] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError('');
    try {
      const response = await api.get(`/analytics/overview/${toQuery({ days })}`);
      setOverview(response.data);
    } catch (error) {
      setOverviewError(getErrorMessage(error, 'Unable to load dashboard analytics.'));
    } finally {
      setOverviewLoading(false);
    }
  }, [days]);

  const loadRecent = useCallback(async () => {
    setRecentLoading(true);
    try {
      const response = await api.get(`/complaints/${toQuery({ page_size: 5, ordering: 'newest' })}`);
      setRecent(response.data.results || []);
    } catch {
      setRecent([]);
    } finally {
      setRecentLoading(false);
    }
  }, []);

  const loadInsights = useCallback(async () => {
    if (role !== 'AUTHORITY' && role !== 'ADMIN') return;
    setInsightsLoading(true);
    const requests = [
      api.get('/analytics/departments/').then((response) => response.data.results || []),
      api.get('/analytics/areas/').then((response) => response.data.results || []),
    ];
    if (role === 'ADMIN') {
      requests.push(api.get('/iot/stats/').then((response) => response.data).catch(() => null));
    }
    const results = await Promise.allSettled(requests);
    if (results[0]?.status === 'fulfilled') setDepartments(results[0].value);
    if (results[1]?.status === 'fulfilled') setAreas(results[1].value);
    if (results[2]?.status === 'fulfilled') setIotStats(results[2].value);
    setInsightsLoading(false);
  }, [role]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadRecent();
    loadInsights();
  }, [loadRecent, loadInsights]);

  const isCitizen = role === 'CITIZEN';
  const displayName = user?.full_name?.split(' ')[0] || 'there';
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const topAreas = areas.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-brand-700">
            {greeting}, {displayName}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {isCitizen
              ? 'Your civic dashboard'
              : role === 'AUTHORITY'
                ? `${user?.department_name || 'Department'} complaint overview`
                : 'City-wide overview'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {isCitizen
              ? 'Track the issues you reported and see how they are progressing.'
              : role === 'AUTHORITY'
                ? 'Workload and resolution performance for complaints assigned to you or your department.'
                : 'Live complaint activity, department performance, hotspots and IoT monitoring.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" icon={Activity} onClick={() => { loadOverview(); loadRecent(); loadInsights(); }} loading={overviewLoading}>
            Refresh
          </Button>
          {role !== 'AUTHORITY' && (
            <Link to="/app/complaints/new" className={buttonStyles({ variant: 'primary' })}>
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Report an issue
            </Link>
          )}
        </div>
      </div>

      {/* KPIs */}
      {overviewError && !overview ? (
        <ErrorState message={overviewError} onRetry={loadOverview} />
      ) : overviewLoading && !overview ? (
        <Card>
          <LoadingState label="Loading analytics…" />
        </Card>
      ) : overview ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={isCitizen ? 'Complaints reported' : role === 'AUTHORITY' ? 'In your scope' : 'Total complaints'}
              value={formatNumber(overview.total)}
              hint={`${overview.by_status.find((s) => s.status === 'SUBMITTED')?.count || 0} awaiting triage`}
              icon={ClipboardList}
              tone="brand"
            />
            <KpiCard
              label="Pending resolution"
              value={formatNumber(overview.pending)}
              hint="Awaiting action or verification"
              icon={Clock}
              tone="amber"
            />
            <KpiCard
              label="Resolved"
              value={formatNumber(overview.resolved)}
              hint={`${overview.verified} citizen-verified`}
              icon={CheckCircle2}
              tone="civic"
            />
            <KpiCard
              label="Resolution rate"
              value={`${overview.resolution_rate}%`}
              hint={`${overview.rejected} rejected · ${overview.trend_days}-day trend below`}
              icon={TrendingUp}
              tone="sky"
            />
          </div>

          {overviewError && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              Showing the last loaded analytics. Refresh to try again.
            </p>
          )}

          {/* Trend + status */}
          <div className="grid gap-5 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader
                title="Complaint activity"
                subtitle="New reports compared with resolved complaints"
                icon={TrendingUp}
                action={
                  <Select
                    value={days}
                    onChange={(event) => setDays(event.target.value)}
                    className="w-40"
                    aria-label="Trend period"
                  >
                    {RANGE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                }
              />
              <div className="px-4 pb-5 pt-4 sm:px-5">
                <TrendChart data={overview.trend} height={270} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Status breakdown" subtitle="Where complaints stand right now" icon={CircleDot} />
              <div className="px-5 py-5">
                <StatusDonut data={overview.by_status} height={230} />
              </div>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Complaints by category" subtitle="Top categories in your scope" icon={Building2} />
              <div className="px-4 pb-5 pt-4 sm:px-5">
                <CategoryBarChart data={overview.by_category} height={260} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Priority mix" subtitle="How urgent the current workload is" icon={Activity} />
              <div className="px-4 pb-5 pt-4 sm:px-5">
                <PriorityBarChart data={overview.by_priority} height={260} />
              </div>
            </Card>
          </div>
        </>
      ) : null}

      {/* Role-specific operational insights */}
      {!isCitizen && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card className="overflow-hidden">
            <CardHeader
              title="Department performance"
              subtitle={role === 'AUTHORITY' ? 'Your department' : 'Across all departments'}
              icon={Building2}
              action={
                <Link to="/app/complaints" className="text-xs font-semibold text-brand-700 hover:text-brand-900">
                  Open queue →
                </Link>
              }
            />
            {insightsLoading && departments.length === 0 ? (
              <LoadingState label="Loading department stats…" />
            ) : departments.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No department data yet"
                description="Departments appear once they are created and complaints are assigned."
                className="m-5 border-0 bg-transparent"
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                      <th className="px-5 py-2.5 font-semibold">Department</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Pending</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Resolved</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Rate</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Avg time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {departments.slice(0, 8).map((dept) => (
                      <tr key={dept.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3">
                          <p className="font-semibold text-slate-800">{dept.name}</p>
                          <p className="text-xs text-slate-400">
                            {dept.code} · {dept.officers_count} officer{dept.officers_count === 1 ? '' : 's'}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right font-medium text-slate-700">{dept.total}</td>
                        <td className="px-3 py-3 text-right text-amber-700">{dept.pending}</td>
                        <td className="px-3 py-3 text-right text-civic-700">{dept.resolved}</td>
                        <td className="px-3 py-3 text-right">
                          <span className="font-semibold text-slate-800">{dept.resolution_rate}%</span>
                        </td>
                        <td className="px-5 py-3 text-right text-slate-600">
                          {dept.avg_resolution_hours === null ? '—' : formatHours(dept.avg_resolution_hours)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <CardHeader
              title="Area hotspots"
              subtitle="Where complaints are concentrated"
              icon={MapPin}
            />
            {insightsLoading && topAreas.length === 0 ? (
              <LoadingState label="Loading area statistics…" />
            ) : topAreas.length === 0 ? (
              <EmptyState
                icon={MapPin}
                title="No area data yet"
                description="Area-wise statistics appear when complaints include a locality or ward."
                className="m-5 border-0 bg-transparent"
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[440px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                      <th className="px-5 py-2.5 font-semibold">Area</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Pending</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Resolved</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {topAreas.map((area) => (
                      <tr key={area.area} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3">
                          <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            {area.area}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-medium text-slate-700">{area.total}</td>
                        <td className="px-3 py-3 text-right text-amber-700">{area.pending}</td>
                        <td className="px-3 py-3 text-right text-civic-700">{area.resolved}</td>
                        <td className="px-5 py-3 text-right font-semibold text-slate-800">
                          {area.resolution_rate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Citizen quick actions */}
      {isCitizen && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Link
            to="/app/complaints/new"
            className="group rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-700 to-brand-800 p-5 text-white shadow-card transition hover:shadow-card-hover"
          >
            <PlusCircle className="h-6 w-6 text-brand-100" aria-hidden="true" />
            <p className="mt-3 font-semibold">Report a civic issue</p>
            <p className="mt-1 text-sm text-brand-100/90">
              Add a photo, pin the spot and submit in under a minute.
            </p>
          </Link>
          <Link
            to="/app/complaints"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition hover:border-brand-200 hover:shadow-card-hover"
          >
            <FileText className="h-6 w-6 text-brand-700" aria-hidden="true" />
            <p className="mt-3 font-semibold text-slate-900">Track my complaints</p>
            <p className="mt-1 text-sm text-slate-500">
              Filter by status, check timelines and verify completed fixes.
            </p>
          </Link>
          <Link
            to="/map"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition hover:border-brand-200 hover:shadow-card-hover"
          >
            <MapPin className="h-6 w-6 text-civic-600" aria-hidden="true" />
            <p className="mt-3 font-semibold text-slate-900">Explore the public map</p>
            <p className="mt-1 text-sm text-slate-500">
              See what has been reported and resolved across the city.
            </p>
          </Link>
        </div>
      )}

      {/* Admin IoT summary */}
      {role === 'ADMIN' && iotStats && (
        <Card className="overflow-hidden">
          <CardHeader
            title="IoT sensor network"
            subtitle="Live platform telemetry from the simulated demo sensor feed"
            icon={Cpu}
            action={
              <Link
                to="/app/admin/iot"
                className={buttonStyles({ variant: 'outline', size: 'sm' })}
              >
                Manage devices
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />
          <div className="grid gap-4 px-5 py-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">Devices online</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {iotStats.devices_online}
                <span className="text-sm font-medium text-slate-400"> / {iotStats.devices_total}</span>
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">Readings (24h)</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{formatNumber(iotStats.readings_last_24h)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">Unacknowledged alerts</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{iotStats.alerts_unacknowledged}</p>
            </div>
            <div className="flex items-center rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
              Sensor readings are generated by a clearly labelled software simulator for demonstration —
              not from physical hardware.
            </div>
          </div>
        </Card>
      )}

      {/* Recent complaints */}
      <Card className="overflow-hidden">
        <CardHeader
          title={
            isCitizen ? 'Your recent complaints' : role === 'AUTHORITY' ? 'Recently received in your queue' : 'Latest complaints'
          }
          subtitle="Newest first"
          icon={ClipboardList}
          action={
            <Link
              to="/app/complaints"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-900"
            >
              View all <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        />
        {recentLoading && recent.length === 0 ? (
          <LoadingState label="Loading recent complaints…" />
        ) : (
          <RecentComplaints items={recent} role={role} />
        )}
      </Card>

      {isCitizen && (
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">How resolution verification works</p>
              <p className="mt-0.5 text-sm text-slate-500">
                When an authority marks your complaint resolved, you decide whether the fix is complete.
                Verify it or reopen it with a note — you’ll be notified at every step.
              </p>
            </div>
          </div>
          <Link to="/how-it-works" className={buttonStyles({ variant: 'outline', size: 'sm', className: 'shrink-0' })}>
            Learn more
          </Link>
        </div>
      )}
    </div>
  );
}
