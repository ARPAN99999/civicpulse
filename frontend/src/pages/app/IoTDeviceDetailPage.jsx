import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BellRing,
  Building2,
  CheckCheck,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  FlaskConical,
  Gauge,
  Info,
  MapPin,
  Pencil,
  Radio,
  RefreshCw,
  Terminal,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import api, { getErrorMessage, toQuery } from '../../lib/api.js';
import { DEVICE_STATUS_META } from '../../lib/constants.js';
import {
  formatDateTime,
  formatMeasurement,
  formatNumber,
  timeAgo,
} from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import Card, { CardHeader } from '../../components/ui/Card.jsx';
import Badge, { DeviceStatusBadge } from '../../components/ui/Badge.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { ReadingChart } from '../../components/charts/Charts.jsx';
import DeviceFormModal from '../../components/iot/DeviceFormModal.jsx';

const HOURS_OPTIONS = [
  { value: '24', label: 'Last 24 hours' },
  { value: '168', label: 'Last 7 days' },
  { value: '720', label: 'Last 30 days' },
];

const STATUS_ACTIONS = [
  { value: 'online', label: 'Online', icon: Wifi },
  { value: 'offline', label: 'Offline', icon: WifiOff },
  { value: 'maintenance', label: 'Maintenance', icon: Wrench },
];

function readingTimeLabel(value, hours) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const options =
    Number(hours) <= 24
      ? { hour: 'numeric', minute: '2-digit' }
      : { day: 'numeric', month: 'short' };
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function SummaryTile({ label, icon: Icon, children, hint, tone = 'brand' }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700',
    civic: 'bg-civic-50 text-civic-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    slate: 'bg-slate-100 text-slate-600',
    sky: 'bg-sky-50 text-sky-700',
  };
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <div className="mt-2 min-w-0 text-slate-900">{children}</div>
          {hint && <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{hint}</p>}
        </div>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            tones[tone] || tones.brand
          }`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
    </Card>
  );
}

export default function IoTDeviceDetailPage() {
  const { deviceId } = useParams();
  const { toast } = useToast();
  const encodedId = encodeURIComponent(deviceId);

  const [device, setDevice] = useState(null);
  const [deviceLoading, setDeviceLoading] = useState(true);
  const [deviceError, setDeviceError] = useState('');

  const [hours, setHours] = useState('24');
  const [readings, setReadings] = useState([]);
  const [readingsLoading, setReadingsLoading] = useState(true);
  const [readingsError, setReadingsError] = useState('');

  const [alerts, setAlerts] = useState([]);
  const [alertsCount, setAlertsCount] = useState(0);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertsError, setAlertsError] = useState('');
  const [alertBusyId, setAlertBusyId] = useState(null);

  const [editingOpen, setEditingOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  const loadDevice = useCallback(
    async (silent = false) => {
      if (!silent) setDeviceLoading(true);
      setDeviceError('');
      try {
        const response = await api.get(`/iot/devices/${encodedId}/`);
        setDevice(response.data);
      } catch (error) {
        if (!silent) {
          setDevice(null);
          if (error.response?.status === 404) {
            setDeviceError('This IoT device could not be found. It may have been removed.');
          } else {
            setDeviceError(getErrorMessage(error, 'Unable to load this device right now.'));
          }
        }
      } finally {
        if (!silent) setDeviceLoading(false);
      }
    },
    [encodedId],
  );

  const loadReadings = useCallback(
    async (range = hours, silent = false) => {
      if (!silent) setReadingsLoading(true);
      setReadingsError('');
      try {
        const response = await api.get(
          `/iot/devices/${encodedId}/readings/${toQuery({ hours: range, limit: 200 })}`,
        );
        setReadings(response.data.results || []);
      } catch (error) {
        if (!silent) {
          setReadings([]);
          setReadingsError(getErrorMessage(error, 'Unable to load sensor readings right now.'));
        }
      } finally {
        if (!silent) setReadingsLoading(false);
      }
    },
    [encodedId, hours],
  );

  const loadAlerts = useCallback(
    async (silent = false) => {
      if (!silent) setAlertsLoading(true);
      setAlertsError('');
      try {
        const response = await api.get(`/iot/alerts/${toQuery({ device: deviceId, page_size: 10 })}`);
        setAlerts(response.data.results || []);
        setAlertsCount(response.data.count || 0);
      } catch (error) {
        if (!silent) {
          setAlerts([]);
          setAlertsCount(0);
          setAlertsError(getErrorMessage(error, 'Unable to load device alerts right now.'));
        }
      } finally {
        if (!silent) setAlertsLoading(false);
      }
    },
    [deviceId],
  );

  useEffect(() => {
    loadDevice();
  }, [loadDevice]);

  useEffect(() => {
    loadReadings(hours);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadReadings]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const primarySensor = device?.sensor_type || '';

  const chartData = useMemo(() => {
    const rows = readings
      .filter((reading) => !primarySensor || reading.sensor_type === primarySensor)
      .slice()
      .reverse();
    return rows.map((reading) => ({
      time: readingTimeLabel(reading.recorded_at, hours),
      fullTime: formatDateTime(reading.recorded_at),
      value: Number(reading.value),
    }));
  }, [readings, primarySensor, hours]);

  const handleAcknowledge = async (alert) => {
    setAlertBusyId(alert.id);
    try {
      await api.post(`/iot/alerts/${alert.id}/acknowledge/`);
      toast.success('Alert acknowledged.');
      await Promise.all([loadAlerts(true), loadDevice(true)]);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Unable to acknowledge this alert right now.'));
    } finally {
      setAlertBusyId(null);
    }
  };

  const handleSetStatus = async (nextStatus) => {
    if (!device || nextStatus === device.status) return;
    setStatusBusy(nextStatus);
    try {
      const response = await api.post(`/iot/devices/${encodedId}/set-status/`, {
        status: nextStatus,
      });
      setDevice((current) => ({
        ...current,
        ...response.data,
        unacknowledged_alerts: current?.unacknowledged_alerts,
        readings_count: current?.readings_count,
        latest_reading: response.data.latest_reading ?? current?.latest_reading,
      }));
      toast.success(
        `Device status set to ${DEVICE_STATUS_META[nextStatus]?.label || nextStatus}.`,
        'Status updated',
      );
      loadDevice(true);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Unable to update the device status right now.'));
    } finally {
      setStatusBusy(null);
    }
  };

  const refreshAll = async () => {
    setRefreshing(true);
    await Promise.all([loadDevice(true), loadReadings(hours, true), loadAlerts(true)]);
    setRefreshing(false);
  };

  const handleDeviceSaved = () => {
    loadDevice(true);
    loadReadings(hours, true);
    loadAlerts(true);
  };

  const copyText = async (key, text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(`${label} copied to clipboard.`);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? '' : current));
      }, 2000);
    } catch {
      toast.error('Copying is not available in this browser. Select and copy the text manually.');
    }
  };

  if (deviceLoading && !device) {
    return (
      <div className="space-y-4">
        <Link
          to="/app/admin/iot"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to IoT devices
        </Link>
        <Card>
          <LoadingState label="Loading device…" className="py-20" />
        </Card>
      </div>
    );
  }

  if (deviceError && !device) {
    return (
      <div className="space-y-4">
        <Link
          to="/app/admin/iot"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to IoT devices
        </Link>
        <ErrorState message={deviceError} onRetry={() => loadDevice()} className="py-16" />
      </div>
    );
  }

  if (!device) return null;

  const latest = device.latest_reading;
  const hasThresholds =
    (device.alert_min !== null && device.alert_min !== undefined) ||
    (device.alert_max !== null && device.alert_max !== undefined);
  const hasCoordinates =
    Number.isFinite(Number(device.latitude)) &&
    device.latitude !== null &&
    device.latitude !== undefined &&
    Number.isFinite(Number(device.longitude)) &&
    device.longitude !== null &&
    device.longitude !== undefined;

  const readingsTopic = `<MQTT_TOPIC_PREFIX>/devices/${device.device_id}/readings`;
  const statusTopic = `<MQTT_TOPIC_PREFIX>/devices/${device.device_id}/status`;
  const readingPayload = JSON.stringify({
    sensor_type: device.sensor_type,
    value: 123.4,
    unit: device.unit,
    recorded_at: new Date().toISOString(),
  });
  const statusPayload = JSON.stringify({ status: 'online' });
  const simulatorCommand = `python manage.py simulate_iot_devices --device ${device.device_id} --direct --interval 3`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/app/admin/iot"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to IoT devices
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" icon={Pencil} onClick={() => setEditingOpen(true)}>
            Edit device
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={RefreshCw}
            loading={refreshing}
            onClick={refreshAll}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Header */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <Cpu className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <DeviceStatusBadge status={device.status} />
                <Badge tone="slate">{device.device_type_display}</Badge>
                <Badge tone="amber" dot>
                  Simulated feed · demo
                </Badge>
              </div>
              <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl">
                {device.device_name}
              </h1>
              <p className="mt-1 font-mono text-xs text-slate-500">{device.device_id}</p>
              <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>
                  {device.location}
                  {device.department_name ? ` · ${device.department_name}` : ''}
                </span>
              </p>
            </div>
          </div>

          <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Manual status override
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {STATUS_ACTIONS.map((action) => {
                const Icon = action.icon;
                const active = device.status === action.value;
                return (
                  <button
                    key={action.value}
                    type="button"
                    disabled={Boolean(statusBusy) || active}
                    onClick={() => handleSetStatus(action.value)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed ${
                      active
                        ? 'border-brand-300 bg-brand-50 text-brand-800'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60'
                    }`}
                    aria-pressed={active}
                  >
                    {statusBusy === action.value ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {action.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 max-w-xs text-[11px] leading-relaxed text-slate-500">
              For demos and maintenance windows. A new MQTT reading or status message can change
              the status again.
            </p>
          </div>
        </div>
      </Card>

      {device.is_stale && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-sm text-amber-950 sm:px-5">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">This device has stopped reporting</p>
            <p className="mt-0.5 text-amber-900/90">
              It is marked online but has not sent a reading or status update within the offline
              timeout window. The background maintenance task will mark it offline automatically.
            </p>
          </div>
        </div>
      )}

      {/* Explicit simulated-data disclosure */}
      <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 text-amber-950 sm:flex-row sm:items-start sm:px-5">
        <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
        <p className="text-xs leading-relaxed sm:text-sm">
          <span className="font-semibold">Simulated data only — no physical hardware is connected.</span>{' '}
          Readings, status changes and alerts shown here come from the bundled demo simulator or
          manual MQTT test publishes, not from real-world sensors.
        </p>
      </div>

      {/* Summary tiles */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile
          label="Latest reading"
          icon={Activity}
          tone="brand"
          hint={
            latest
              ? `Sensor: ${latest.sensor_type} · ${formatDateTime(latest.recorded_at)}`
              : 'Waiting for the first MQTT reading'
          }
        >
          {latest ? (
            <p className="text-2xl font-bold tracking-tight sm:text-3xl">
              {formatMeasurement(latest.value, latest.unit || device.unit)}
            </p>
          ) : (
            <p className="text-lg font-semibold text-slate-500">No data yet</p>
          )}
        </SummaryTile>

        <SummaryTile
          label="Last seen"
          icon={Clock}
          tone={device.status === 'online' ? 'civic' : 'slate'}
          hint={
            device.is_stale
              ? 'Outside the expected reporting window'
              : 'Online devices are marked offline after the configured timeout without data.'
          }
        >
          <p className="text-lg font-semibold">
            {device.last_seen ? timeAgo(device.last_seen) : 'Never'}
          </p>
          {device.last_seen && (
            <p className="mt-0.5 text-xs text-slate-500">{formatDateTime(device.last_seen)}</p>
          )}
        </SummaryTile>

        <SummaryTile
          label="Alert thresholds"
          icon={Gauge}
          tone={hasThresholds ? 'amber' : 'slate'}
          hint={
            hasThresholds
              ? `Alerts fire for ${device.sensor_type} readings outside this range.`
              : 'Set a minimum or maximum threshold to raise alerts automatically.'
          }
        >
          {hasThresholds ? (
            <div className="space-y-1 text-sm font-semibold">
              <p>
                Min:{' '}
                {device.alert_min !== null && device.alert_min !== undefined
                  ? formatMeasurement(device.alert_min, device.unit)
                  : '—'}
              </p>
              <p>
                Max:{' '}
                {device.alert_max !== null && device.alert_max !== undefined
                  ? formatMeasurement(device.alert_max, device.unit)
                  : '—'}
              </p>
            </div>
          ) : (
            <p className="text-lg font-semibold text-slate-500">Not configured</p>
          )}
        </SummaryTile>

        <SummaryTile
          label="Open alerts"
          icon={BellRing}
          tone={device.unacknowledged_alerts > 0 ? 'rose' : 'civic'}
          hint={`${formatNumber(device.readings_count)} reading${
            device.readings_count === 1 ? '' : 's'
          } stored in total`}
        >
          <p className="text-2xl font-bold tracking-tight sm:text-3xl">
            {formatNumber(device.unacknowledged_alerts)}
          </p>
        </SummaryTile>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {/* Readings chart */}
          <Card>
            <CardHeader
              title="Simulated readings"
              subtitle={`${chartData.length} reading${
                chartData.length === 1 ? '' : 's'
              } for primary sensor “${device.sensor_type}” shown oldest to newest`}
              icon={Activity}
              action={
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  {HOURS_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setHours(option.value)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                        hours === option.value
                          ? 'bg-white text-brand-800 shadow-sm ring-1 ring-slate-200'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                      aria-pressed={hours === option.value}
                    >
                      {option.label.replace('Last ', '')}
                    </button>
                  ))}
                </div>
              }
            />
            <div className="px-4 py-5 sm:px-5">
              {readingsError ? (
                <ErrorState
                  message={readingsError}
                  onRetry={() => loadReadings(hours)}
                  className="border-0"
                />
              ) : readingsLoading ? (
                <LoadingState label="Loading readings…" className="py-16" />
              ) : (
                <>
                  <ReadingChart
                    data={chartData}
                    unit={device.unit}
                    alertMin={device.alert_min}
                    alertMax={device.alert_max}
                    height={300}
                    emptyLabel={`No simulated readings for “${device.sensor_type}” in the selected period yet`}
                  />
                  {hasThresholds && chartData.length > 0 && (
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                      <span className="inline-block h-0 w-4 border-t-2 border-dashed border-rose-500" />
                      Max / min dashed lines mark the configured alert thresholds.
                    </p>
                  )}
                </>
              )}
            </div>
          </Card>

          {/* Readings table */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Reading history"
              subtitle={
                readings.length
                  ? `Showing the latest ${readings.length} reading${readings.length === 1 ? '' : 's'} from the selected period`
                  : 'No readings in the selected period'
              }
              icon={Radio}
            />
            {readingsError ? (
              <ErrorState
                message={readingsError}
                onRetry={() => loadReadings(hours)}
                className="m-5 border-0"
              />
            ) : readingsLoading && readings.length === 0 ? (
              <LoadingState label="Loading readings…" className="py-12" />
            ) : readings.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No readings received yet"
                description={`Run the simulator or publish a JSON payload to the device's MQTT topic to ingest simulated readings.${
                  hours !== '24' ? ' Try a longer time range above.' : ''
                }`}
                className="m-5 border-0 bg-transparent"
              />
            ) : (
              <div className={`max-h-[440px] overflow-auto ${readingsLoading ? 'opacity-60' : ''}`}>
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_#e2e8f0]">
                    <tr className="text-xs uppercase tracking-wide text-slate-400">
                      <th className="px-5 py-3 font-semibold">Recorded at</th>
                      <th className="px-3 py-3 font-semibold">Sensor</th>
                      <th className="px-3 py-3 text-right font-semibold">Value</th>
                      <th className="px-5 py-3 text-right font-semibold">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {readings.map((reading) => (
                      <tr key={reading.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-5 py-3 text-slate-700">
                          {formatDateTime(reading.recorded_at)}
                        </td>
                        <td className="px-3 py-3">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                            {reading.sensor_type}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-slate-900">
                          {formatMeasurement(reading.value, reading.unit)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right">
                          <Badge tone="amber">Simulated / MQTT</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Alerts for this device */}
          <Card className="overflow-hidden">
            <CardHeader
              title="Device alerts"
              subtitle={
                alertsCount
                  ? alertsCount > alerts.length
                    ? `Showing the latest ${alerts.length} of ${alertsCount} alerts recorded for this device`
                    : `${alertsCount} alert${alertsCount === 1 ? '' : 's'} recorded for this device`
                  : 'No threshold alerts recorded for this device'
              }
              icon={BellRing}
            />
            {alertsError ? (
              <ErrorState
                message={alertsError}
                onRetry={() => loadAlerts()}
                className="m-5 border-0"
              />
            ) : alertsLoading && alerts.length === 0 ? (
              <LoadingState label="Loading alerts…" className="py-12" />
            ) : alerts.length === 0 ? (
              <EmptyState
                icon={BellRing}
                title="No alerts for this device"
                description="Alerts are raised automatically when a reading of the primary sensor type crosses the configured minimum or maximum threshold."
                className="m-5 border-0 bg-transparent"
              />
            ) : (
              <ul className={`divide-y divide-slate-100 ${alertsLoading ? 'opacity-60' : ''}`}>
                {alerts.map((alert) => {
                  const isHigh = alert.alert_type === 'threshold_high';
                  return (
                    <li
                      key={alert.id}
                      className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5"
                    >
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
                          <span
                            className="text-xs text-slate-400"
                            title={formatDateTime(alert.created_at)}
                          >
                            {timeAgo(alert.created_at)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-slate-900">
                          {alert.message}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Value{' '}
                          <span className="font-semibold text-slate-700">
                            {formatMeasurement(alert.value, device.unit)}
                          </span>{' '}
                          vs threshold{' '}
                          <span className="font-semibold text-slate-700">
                            {formatMeasurement(alert.threshold, device.unit)}
                          </span>
                          {' · '}
                          {formatDateTime(alert.created_at)}
                        </p>
                        {alert.is_acknowledged && (
                          <p className="mt-1 text-xs text-slate-400">
                            Acknowledged
                            {alert.acknowledged_by_name
                              ? ` by ${alert.acknowledged_by_name}`
                              : ''}
                            {alert.acknowledged_at
                              ? ` on ${formatDateTime(alert.acknowledged_at)}`
                              : ''}
                          </p>
                        )}
                      </div>
                      {!alert.is_acknowledged && (
                        <Button
                          variant="outline"
                          size="sm"
                          icon={CheckCheck}
                          loading={alertBusyId === alert.id}
                          onClick={() => handleAcknowledge(alert)}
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
          </Card>
        </div>

        {/* Sidebar */}
        <aside className="space-y-5">
          <Card>
            <CardHeader title="Device information" icon={Info} />
            <dl className="divide-y divide-slate-100 px-5 py-2 text-sm">
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-xs font-medium text-slate-500">Device ID</dt>
                <dd className="min-w-0 break-all text-right font-mono text-xs font-semibold text-slate-700">
                  {device.device_id}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-xs font-medium text-slate-500">Type</dt>
                <dd className="text-right text-slate-800">{device.device_type_display}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-xs font-medium text-slate-500">Primary sensor</dt>
                <dd className="text-right">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                    {device.sensor_type}
                  </span>
                  {device.unit && <span className="ml-1.5 text-slate-600">{device.unit}</span>}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-xs font-medium text-slate-500">Department</dt>
                <dd className="text-right text-slate-800">
                  {device.department_name || <span className="text-slate-400">—</span>}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-xs font-medium text-slate-500">Location</dt>
                <dd className="text-right text-slate-800">{device.location}</dd>
              </div>
              {hasCoordinates && (
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-xs font-medium text-slate-500">Coordinates</dt>
                  <dd className="text-right">
                    <span className="block font-mono text-xs text-slate-600">
                      {Number(device.latitude).toFixed(5)}, {Number(device.longitude).toFixed(5)}
                    </span>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${device.latitude}&mlon=${device.longitude}#map=17/${device.latitude}/${device.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-900"
                    >
                      View on OpenStreetMap
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </dd>
                </div>
              )}
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-xs font-medium text-slate-500">Registered</dt>
                <dd className="text-right text-xs text-slate-600">
                  {formatDateTime(device.created_at)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-xs font-medium text-slate-500">Last updated</dt>
                <dd className="text-right text-xs text-slate-600">
                  {formatDateTime(device.updated_at)}
                </dd>
              </div>
            </dl>
          </Card>

          {/* MQTT integration help */}
          <Card className="border-slate-800 bg-slate-900 text-slate-200">
            <div className="flex items-center gap-2.5 border-b border-white/10 px-5 py-4">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-brand-200">
                <Radio className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-white">MQTT integration</h2>
                <p className="text-xs text-slate-400">Mosquitto-compatible · demo payloads</p>
              </div>
            </div>
            <div className="space-y-4 px-5 py-4 text-xs">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-300">Readings topic</p>
                  <button
                    type="button"
                    onClick={() => copyText('readings-topic', readingsTopic, 'Readings topic')}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-brand-300 hover:bg-white/10 hover:text-white"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    {copiedKey === 'readings-topic' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <code className="mt-1.5 block break-all rounded-lg bg-black/30 px-2.5 py-2 font-mono text-[11px] text-brand-200">
                  {readingsTopic}
                </code>
                <p className="mt-1.5 text-slate-400">Example JSON payload (simulated value):</p>
                <code className="mt-1 block break-all rounded-lg bg-black/30 px-2.5 py-2 font-mono text-[11px] text-slate-300">
                  {readingPayload}
                </code>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-300">Status topic</p>
                  <button
                    type="button"
                    onClick={() => copyText('status-topic', statusTopic, 'Status topic')}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-brand-300 hover:bg-white/10 hover:text-white"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    {copiedKey === 'status-topic' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <code className="mt-1.5 block break-all rounded-lg bg-black/30 px-2.5 py-2 font-mono text-[11px] text-brand-200">
                  {statusTopic}
                </code>
                <code className="mt-1 block break-all rounded-lg bg-black/30 px-2.5 py-2 font-mono text-[11px] text-slate-300">
                  {statusPayload}
                </code>
              </div>
              <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2.5 text-[11px] leading-relaxed text-amber-100">
                <span className="font-semibold">Demo only:</span> payloads above are examples. Use
                the simulator below to generate random demo readings — no physical sensors are
                involved.
              </div>
            </div>
          </Card>

          {/* Simulator command */}
          <Card className="p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <Terminal className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Simulate this device</h2>
                <p className="text-xs text-slate-500">Run from the backend folder</p>
              </div>
            </div>
            <div className="mt-3 rounded-xl bg-slate-950 px-3 py-2.5">
              <code className="block break-all font-mono text-[11px] leading-relaxed text-slate-200">
                {simulatorCommand}
              </code>
            </div>
            <Button
              variant="outline"
              size="sm"
              icon={Copy}
              className="mt-3 w-full"
              onClick={() => copyText('sim-command', simulatorCommand, 'Simulator command')}
            >
              {copiedKey === 'sim-command' ? 'Copied!' : 'Copy command'}
            </Button>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              <span className="font-semibold text-slate-600">--direct</span> bypasses MQTT and
              ingests through the same validation service as the MQTT listener. Omit it (and run{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">mqtt_listen</code>) to
              publish through a Mosquitto-compatible broker instead.
            </p>
            <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
              <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span>
                Device status, colour and alert badges update after refreshing this page. Readings
                and alerts are stored by the backend only for registered devices.
              </span>
            </div>
          </Card>

          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-100 bg-rose-50/70 px-4 py-3.5 text-xs leading-relaxed text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
            <span>
              Data source: <span className="font-semibold">simulated / demo</span>. CivicPulse does
              not claim any real hardware integration in this environment.
            </span>
          </div>
        </aside>
      </div>

      <DeviceFormModal
        open={editingOpen}
        onClose={() => setEditingOpen(false)}
        device={device}
        onSaved={(saved, message) => {
          toast.success(`${saved.device_name}: ${message}`);
          handleDeviceSaved();
        }}
      />
    </div>
  );
}
