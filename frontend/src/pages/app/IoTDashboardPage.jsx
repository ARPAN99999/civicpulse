import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCheck,
  Cpu,
  FlaskConical,
  Gauge,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Wifi,
} from 'lucide-react';
import api, { getErrorMessage, toQuery } from '../../lib/api.js';
import {
  DEVICE_STATUS_META,
  DEVICE_TYPES,
  SENSOR_PRESETS,
} from '../../lib/constants.js';
import {
  formatDateTime,
  formatMeasurement,
  formatNumber,
  timeAgo,
} from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge, { DeviceStatusBadge } from '../../components/ui/Badge.jsx';
import { Select } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import DeviceFormModal from '../../components/iot/DeviceFormModal.jsx';

const PAGE_SIZE = 20;

const DEVICE_ICON_BY_TYPE = {
  air_quality: 'AQI',
  water_level: 'WL',
  noise: 'dB',
  temperature: '°C',
  humidity: '%',
  weather: 'WX',
  other: 'IoT',
};

function IotStatCard({ label, value, hint, icon: Icon, tone = 'brand', highlight = false }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700',
    civic: 'bg-civic-50 text-civic-700',
    sky: 'bg-sky-50 text-sky-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
  };
  return (
    <Card className={`p-5 ${highlight ? 'border-amber-300 ring-1 ring-amber-200' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{value}</p>
          {hint && <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{hint}</p>}
        </div>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
    </Card>
  );
}

function DeviceCard({ device }) {
  const latest = device.latest_reading;
  const hasThresholds =
    (device.alert_min !== null && device.alert_min !== undefined) ||
    (device.alert_max !== null && device.alert_max !== undefined);
  const hasAlerts = device.unacknowledged_alerts > 0;
  return (
    <Link
      to={`/app/admin/iot/${encodeURIComponent(device.device_id)}`}
      className={`group flex min-w-0 flex-col rounded-2xl border bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover ${
        hasAlerts ? 'border-amber-300' : 'border-slate-200/80 hover:border-brand-200'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white">
            {DEVICE_ICON_BY_TYPE[device.device_type] || 'IoT'}
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-semibold text-slate-900 group-hover:text-brand-800">
              {device.device_name}
            </h3>
            <p className="truncate font-mono text-[11px] text-slate-400">{device.device_id}</p>
            <p className="mt-1 text-xs text-slate-500">
              {device.device_type_display} · {device.sensor_type}
            </p>
          </div>
        </div>
        <DeviceStatusBadge status={device.status} className="shrink-0" />
      </div>

      <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
        {latest ? (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Latest reading
            </p>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <p className="text-2xl font-bold tracking-tight text-slate-900">
                {formatMeasurement(latest.value, latest.unit || device.unit)}
              </p>
              <span className="text-xs text-slate-500" title={formatDateTime(latest.recorded_at)}>
                {timeAgo(latest.recorded_at)}
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-2 text-sm text-slate-500">
            <span>No readings received yet</span>
            <span className="text-xs">Awaiting MQTT</span>
          </div>
        )}
      </div>

      <dl className="mt-4 space-y-2 text-xs text-slate-600">
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{device.location}</span>
        </div>
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span>
            Last seen:{' '}
            {device.last_seen ? (
              <span title={formatDateTime(device.last_seen)}>{timeAgo(device.last_seen)}</span>
            ) : (
              'never'
            )}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Gauge className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span>
            {hasThresholds ? (
              <>
                Alerts:{' '}
                {device.alert_min !== null && device.alert_min !== undefined
                  ? `< ${formatMeasurement(device.alert_min, device.unit)}`
                  : ''}
                {device.alert_min !== null &&
                device.alert_min !== undefined &&
                device.alert_max !== null &&
                device.alert_max !== undefined
                  ? ' · '
                  : ''}
                {device.alert_max !== null && device.alert_max !== undefined
                  ? `> ${formatMeasurement(device.alert_max, device.unit)}`
                  : ''}
              </>
            ) : (
              'No alert thresholds configured'
            )}
          </span>
        </div>
      </dl>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        {hasAlerts ? (
          <Badge tone="amber" dot>
            {device.unacknowledged_alerts} open alert{device.unacknowledged_alerts === 1 ? '' : 's'}
          </Badge>
        ) : (
          <span className="text-xs text-slate-400">
            {formatNumber(device.readings_count)} reading{device.readings_count === 1 ? '' : 's'} stored
          </span>
        )}
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
          Details <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

export default function IoTDashboardPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState('devices');
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');

  const [deviceSearchInput, setDeviceSearchInput] = useState('');
  const deviceSearch = useDebouncedValue(deviceSearchInput, 350);
  const [deviceFilters, setDeviceFilters] = useState({ device_type: '', status: '' });
  const [devicePage, setDevicePage] = useState(1);
  const [devices, setDevices] = useState([]);
  const [deviceCount, setDeviceCount] = useState(0);
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [devicesError, setDevicesError] = useState('');
  const deviceSeq = useRef(0);

  const [alertFilter, setAlertFilter] = useState('unacknowledged');
  const [alertPage, setAlertPage] = useState(1);
  const [alerts, setAlerts] = useState([]);
  const [alertCount, setAlertCount] = useState(0);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState('');
  const [alertBusyId, setAlertBusyId] = useState(null);
  const [ackingAll, setAckingAll] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState(null);

  const loadStats = useCallback(async (silent = false) => {
    if (!silent) setStatsLoading(true);
    setStatsError('');
    try {
      const response = await api.get('/iot/stats/');
      setStats(response.data);
    } catch (error) {
      setStatsError(getErrorMessage(error, 'Unable to load IoT statistics.'));
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const loadDevices = useCallback(async () => {
    const seq = ++deviceSeq.current;
    setDevicesLoading(true);
    setDevicesError('');
    try {
      const response = await api.get(
        `/iot/devices/${toQuery({
          page: devicePage,
          search: deviceSearch,
          device_type: deviceFilters.device_type,
          status: deviceFilters.status,
        })}`,
      );
      if (seq !== deviceSeq.current) return;
      setDevices(response.data.results || []);
      setDeviceCount(response.data.count || 0);
    } catch (error) {
      if (seq !== deviceSeq.current) return;
      setDevicesError(getErrorMessage(error, 'Unable to load IoT devices right now.'));
      setDevices([]);
      setDeviceCount(0);
    } finally {
      if (seq === deviceSeq.current) setDevicesLoading(false);
    }
  }, [devicePage, deviceSearch, deviceFilters]);

  const loadAlerts = useCallback(async () => {
    setAlertsLoading(true);
    setAlertsError('');
    try {
      const response = await api.get(
        `/iot/alerts/${toQuery({
          page: alertPage,
          is_acknowledged:
            alertFilter === 'unacknowledged'
              ? 'false'
              : alertFilter === 'acknowledged'
                ? 'true'
                : undefined,
        })}`,
      );
      setAlerts(response.data.results || []);
      setAlertCount(response.data.count || 0);
    } catch (error) {
      setAlertsError(getErrorMessage(error, 'Unable to load IoT alerts right now.'));
      setAlerts([]);
      setAlertCount(0);
    } finally {
      setAlertsLoading(false);
    }
  }, [alertPage, alertFilter]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  useEffect(() => {
    setDevicePage(1);
  }, [deviceSearch, deviceFilters]);

  useEffect(() => {
    if (tab === 'alerts') loadAlerts();
  }, [tab, loadAlerts]);

  useEffect(() => {
    setAlertPage(1);
  }, [alertFilter]);

  const openCreate = () => {
    setEditingDevice(null);
    setFormOpen(true);
  };

  const openEdit = (device) => {
    setEditingDevice(device);
    setFormOpen(true);
  };

  const handleSaved = (saved, message) => {
    toast.success(`${saved.device_name}: ${message}`);
    loadStats();
    loadDevices();
    if (tab === 'alerts') loadAlerts();
  };

  const acknowledgeAlert = async (alert) => {
    setAlertBusyId(alert.id);
    try {
      await api.post(`/iot/alerts/${alert.id}/acknowledge/`);
      toast.success(`Alert for ${alert.device_name} acknowledged.`);
      await Promise.all([loadAlerts(), loadStats(true)]);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Unable to acknowledge this alert.'));
    } finally {
      setAlertBusyId(null);
    }
  };

  const acknowledgeAll = async () => {
    setAckingAll(true);
    try {
      const response = await api.post('/iot/alerts/acknowledge-all/');
      toast.success(
        response.data.updated
          ? `${response.data.updated} alert${response.data.updated === 1 ? '' : 's'} acknowledged.`
          : 'There are no open alerts to acknowledge.',
      );
      await Promise.all([loadAlerts(), loadStats(true)]);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Unable to acknowledge alerts right now.'));
    } finally {
      setAckingAll(false);
    }
  };

  const refreshAll = () => {
    loadStats();
    if (tab === 'devices') loadDevices();
    else loadAlerts();
    if (tab === 'alerts') loadDevices();
  };

  const deviceTypeLabel = (value) => DEVICE_TYPES.find((item) => item.value === value)?.label || value;
  const presetForDevice = editingDevice
    ? SENSOR_PRESETS.find((preset) => preset.value === editingDevice.sensor_type)
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              IoT sensor network
            </h1>
            <Badge tone="amber" dot>
              Demo mode · simulated feed
            </Badge>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">
            Register MQTT-ready sensor devices, watch readings arrive, and acknowledge threshold
            anomalies. Devices turn offline automatically when they stop reporting.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" icon={RefreshCw} onClick={refreshAll} loading={statsLoading}>
            Refresh
          </Button>
          <Button icon={Plus} onClick={openCreate}>
            Register device
          </Button>
        </div>
      </div>

      {/* Explicit simulated-data disclosure */}
      <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-amber-950 sm:flex-row sm:items-start sm:px-5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <FlaskConical className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 text-sm leading-relaxed">
          <p className="font-semibold">Simulated data — no physical sensor hardware is connected</p>
          <p className="mt-0.5 text-amber-900/90">
            In this demo environment, readings and threshold alerts are generated by the bundled
            software simulator (or manual test publishes) and ingested through the MQTT listener. They
            do not come from real-world sensors. The backend is Mosquitto-compatible, so real MQTT
            devices can publish to the same topics later.
          </p>
          <p className="mt-2 break-words font-mono text-[11px] text-amber-800/80">
            Topic: &lt;MQTT_TOPIC_PREFIX&gt;/devices/&lt;device_id&gt;/readings &nbsp;·&nbsp;
            &lt;MQTT_TOPIC_PREFIX&gt;/devices/&lt;device_id&gt;/status
          </p>
        </div>
      </div>

      {/* Stats */}
      {statsError && !stats ? (
        <ErrorState message={statsError} onRetry={() => loadStats()} />
      ) : statsLoading && !stats ? (
        <Card>
          <LoadingState label="Loading IoT statistics…" />
        </Card>
      ) : stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <IotStatCard
            label="Registered devices"
            value={formatNumber(stats.devices_total)}
            hint={`${stats.devices_online} online · ${stats.devices_offline} offline · ${stats.devices_maintenance} maintenance`}
            icon={Cpu}
            tone="brand"
          />
          <IotStatCard
            label="Devices online now"
            value={formatNumber(stats.devices_online)}
            hint="Active within the offline timeout window"
            icon={Wifi}
            tone="civic"
          />
          <IotStatCard
            label="Readings (last 24h)"
            value={formatNumber(stats.readings_last_24h)}
            hint="Simulated MQTT telemetry ingested by the backend"
            icon={Activity}
            tone="sky"
          />
          <IotStatCard
            label="Unacknowledged alerts"
            value={formatNumber(stats.alerts_unacknowledged)}
            hint={`${stats.alerts_last_24h} in the last 24h · ${stats.alerts_total} total`}
            icon={BellRing}
            tone={stats.alerts_unacknowledged > 0 ? 'amber' : 'slate'}
            highlight={stats.alerts_unacknowledged > 0}
          />
        </div>
      ) : null}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-card">
          <button
            type="button"
            onClick={() => setTab('devices')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === 'devices'
                ? 'bg-brand-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            Devices{deviceCount ? ` (${deviceCount})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setTab('alerts')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === 'alerts'
                ? 'bg-brand-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            Alerts
            {stats?.alerts_unacknowledged > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  tab === 'alerts' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                }`}
              >
                {stats.alerts_unacknowledged}
              </span>
            )}
          </button>
        </div>
        <p className="text-xs text-slate-500">
          {stats?.generated_at ? `Stats generated ${timeAgo(stats.generated_at)}` : ''}
        </p>
      </div>

      {tab === 'devices' && (
        <Card className="overflow-hidden">
          <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-[1fr_200px_180px_auto]">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={deviceSearchInput}
                onChange={(event) => setDeviceSearchInput(event.target.value)}
                placeholder="Search by name, device ID, location or sensor…"
                className="input-base pl-9"
                aria-label="Search IoT devices"
              />
            </div>
            <Select
              value={deviceFilters.device_type}
              onChange={(event) =>
                setDeviceFilters((current) => ({ ...current, device_type: event.target.value }))
              }
              aria-label="Filter by device type"
            >
              <option value="">All device types</option>
              {DEVICE_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Select
              value={deviceFilters.status}
              onChange={(event) =>
                setDeviceFilters((current) => ({ ...current, status: event.target.value }))
              }
              aria-label="Filter by device status"
            >
              <option value="">All statuses</option>
              {Object.entries(DEVICE_STATUS_META).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </Select>
            <Button
              variant="ghost"
              onClick={() => {
                setDeviceSearchInput('');
                setDeviceFilters({ device_type: '', status: '' });
              }}
              disabled={!deviceSearchInput && !deviceFilters.device_type && !deviceFilters.status}
            >
              Clear
            </Button>
          </div>

          <div className="p-4 sm:p-5">
            {devicesLoading && devices.length === 0 ? (
              <LoadingState label="Loading devices…" className="py-16" />
            ) : devicesError ? (
              <ErrorState message={devicesError} onRetry={loadDevices} className="border-0" />
            ) : devices.length === 0 ? (
              <EmptyState
                icon={Cpu}
                title={
                  deviceSearch || deviceFilters.device_type || deviceFilters.status
                    ? 'No devices match your filters'
                    : 'No IoT devices registered yet'
                }
                description={
                  deviceSearch || deviceFilters.device_type || deviceFilters.status
                    ? 'Try clearing the search or filters to see all registered devices.'
                    : 'Register a simulated sensor to start ingesting MQTT readings and raise threshold alerts.'
                }
                action={
                  deviceSearch || deviceFilters.device_type || deviceFilters.status ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setDeviceSearchInput('');
                        setDeviceFilters({ device_type: '', status: '' });
                      }}
                    >
                      Clear filters
                    </Button>
                  ) : (
                    <Button icon={Plus} size="sm" onClick={openCreate}>
                      Register the first device
                    </Button>
                  )
                }
                className="border-0 bg-transparent"
              />
            ) : (
              <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 ${devicesLoading ? 'opacity-60' : ''}`}>
                {devices.map((device) => (
                  <DeviceCard key={device.device_id} device={device} />
                ))}
              </div>
            )}
          </div>
          <Pagination
            page={devicePage}
            pageSize={PAGE_SIZE}
            count={deviceCount}
            onPageChange={setDevicePage}
          />
        </Card>
      )}

      {tab === 'alerts' && (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <Select
                value={alertFilter}
                onChange={(event) => setAlertFilter(event.target.value)}
                aria-label="Filter alerts by acknowledgement"
                className="w-48"
              >
                <option value="unacknowledged">Unacknowledged</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="all">All alerts</option>
              </Select>
              <p className="text-xs text-slate-500">
                Alerts are raised when a reading crosses a device’s minimum or maximum threshold.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              icon={CheckCheck}
              onClick={acknowledgeAll}
              loading={ackingAll}
              disabled={!stats?.alerts_unacknowledged}
              className="shrink-0"
            >
              Acknowledge all
            </Button>
          </div>

          {alertsLoading && alerts.length === 0 ? (
            <LoadingState label="Loading alerts…" className="py-16" />
          ) : alertsError ? (
            <ErrorState message={alertsError} onRetry={loadAlerts} className="m-5 border-0" />
          ) : alerts.length === 0 ? (
            <EmptyState
              icon={BellRing}
              title={
                alertFilter === 'unacknowledged'
                  ? 'No unacknowledged alerts'
                  : alertFilter === 'acknowledged'
                    ? 'No acknowledged alerts yet'
                    : 'No IoT alerts yet'
              }
              description={
                alertFilter === 'unacknowledged'
                  ? 'Threshold breaches from simulated or real MQTT readings appear here for follow-up.'
                  : 'Change the filter to view other alerts.'
              }
              action={
                alertFilter !== 'all' ? (
                  <Button variant="outline" size="sm" onClick={() => setAlertFilter('all')}>
                    View all alerts
                  </Button>
                ) : null
              }
              className="m-5 border-0 bg-transparent"
            />
          ) : (
            <ul className={`divide-y divide-slate-100 ${alertsLoading ? 'opacity-60' : ''}`}>
              {alerts.map((alert) => {
                const isHigh = alert.alert_type === 'threshold_high';
                return (
                  <li key={alert.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isHigh ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'
                      }`}
                    >
                      <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={isHigh ? 'rose' : 'amber'}>
                          {isHigh ? 'Above maximum' : 'Below minimum'}
                        </Badge>
                        {alert.is_acknowledged ? (
                          <Badge tone="civic" dot>
                            Acknowledged
                          </Badge>
                        ) : (
                          <Badge tone="amber" dot>
                            Unacknowledged
                          </Badge>
                        )}
                        <span className="text-xs text-slate-400" title={formatDateTime(alert.created_at)}>
                          {timeAgo(alert.created_at)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">{alert.message}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Value <span className="font-semibold text-slate-700">{alert.value}</span> vs
                        threshold <span className="font-semibold text-slate-700">{alert.threshold}</span>
                        {' · '}
                        <Link
                          to={`/app/admin/iot/${encodeURIComponent(alert.device_id)}`}
                          className="font-semibold text-brand-700 hover:text-brand-900"
                        >
                          {alert.device_name} ({alert.device_id})
                        </Link>
                      </p>
                      {alert.is_acknowledged && (
                        <p className="mt-1 text-xs text-slate-400">
                          Acknowledged{alert.acknowledged_by_name ? ` by ${alert.acknowledged_by_name}` : ''}
                          {alert.acknowledged_at ? ` on ${formatDateTime(alert.acknowledged_at)}` : ''}
                        </p>
                      )}
                    </div>
                    {!alert.is_acknowledged && (
                      <Button
                        variant="outline"
                        size="sm"
                        icon={CheckCheck}
                        loading={alertBusyId === alert.id}
                        onClick={() => acknowledgeAlert(alert)}
                        className="shrink-0 self-start"
                      >
                        Acknowledge
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <Pagination
            page={alertPage}
            pageSize={PAGE_SIZE}
            count={alertCount}
            onPageChange={setAlertPage}
          />
        </Card>
      )}

      {/* Quick note for linked readings when editing */}
      {presetForDevice && editingDevice && (
        <p className="sr-only">
          Editing sensor {editingDevice.sensor_type} ({presetForDevice.label}, {presetForDevice.unit})
        </p>
      )}

      <DeviceFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        device={editingDevice}
        onSaved={handleSaved}
      />
    </div>
  );
}
