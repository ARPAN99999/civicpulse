import { useEffect, useState } from 'react';
import { AlertCircle, Cpu, Save } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../lib/api.js';
import { DEVICE_TYPES, SENSOR_PRESETS } from '../../lib/constants.js';
import Button from '../ui/Button.jsx';
import Modal from '../ui/Modal.jsx';
import { Input, Select } from '../ui/Form.jsx';

const EMPTY_FORM = {
  device_id: '',
  device_name: '',
  device_type: 'air_quality',
  location: '',
  latitude: '',
  longitude: '',
  sensor_type: '',
  unit: '',
  alert_min: '',
  alert_max: '',
  department: '',
};

export default function DeviceFormModal({ open, onClose, device, onSaved }) {
  const editing = Boolean(device);
  const [form, setForm] = useState(EMPTY_FORM);
  const [departments, setDepartments] = useState([]);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    if (device) {
      setForm({
        device_id: device.device_id || '',
        device_name: device.device_name || '',
        device_type: device.device_type || 'other',
        location: device.location || '',
        latitude: device.latitude !== null && device.latitude !== undefined ? String(device.latitude) : '',
        longitude: device.longitude !== null && device.longitude !== undefined ? String(device.longitude) : '',
        sensor_type: device.sensor_type || '',
        unit: device.unit || '',
        alert_min: device.alert_min !== null && device.alert_min !== undefined ? String(device.alert_min) : '',
        alert_max: device.alert_max !== null && device.alert_max !== undefined ? String(device.alert_max) : '',
        department: device.department ? String(device.department) : '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setErrors({});
    setFormError('');
    api
      .get('/departments/?page_size=100')
      .then((response) => {
        if (active) setDepartments(response.data.results || response.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, device]);

  const updateField = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => {
      const next = { ...current, [field]: value };
      if (field === 'sensor_type') {
        const preset = SENSOR_PRESETS.find(
          (item) => item.value.toLowerCase() === value.trim().toLowerCase(),
        );
        if (preset) {
          next.unit = preset.unit;
          next.device_type = preset.device_type;
        }
      }
      return next;
    });
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const validate = () => {
    const next = {};
    if (!editing && !/^[A-Za-z0-9_-]{1,64}$/.test(form.device_id.trim())) {
      next.device_id = 'Use 1–64 letters, digits, hyphens or underscores (no spaces).';
    }
    if (form.device_name.trim().length < 2) next.device_name = 'Device name must be at least 2 characters.';
    if (form.location.trim().length < 2) next.location = 'Enter where this device is installed.';
    if (!form.sensor_type.trim()) next.sensor_type = 'Sensor type is required (e.g. aqi, noise_db).';
    if (form.sensor_type.trim().length > 50) next.sensor_type = 'Sensor type must be 50 characters or fewer.';

    const parseOptionalNumber = (raw, field, label, min, max) => {
      if (raw === '' || raw === null || raw === undefined) return null;
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        next[field] = `${label} must be a number.`;
        return null;
      }
      if (min !== undefined && (value < min || value > max)) {
        next[field] = `${label} must be between ${min} and ${max}.`;
        return null;
      }
      return value;
    };

    const latitude = parseOptionalNumber(form.latitude, 'latitude', 'Latitude', -90, 90);
    const longitude = parseOptionalNumber(form.longitude, 'longitude', 'Longitude', -180, 180);
    const alertMin = parseOptionalNumber(form.alert_min, 'alert_min', 'Minimum threshold');
    const alertMax = parseOptionalNumber(form.alert_max, 'alert_max', 'Maximum threshold');
    if (alertMin !== null && alertMax !== null && alertMin > alertMax) {
      next.alert_min = 'Minimum threshold cannot be greater than the maximum threshold.';
    }
    return { errors: next, latitude, longitude, alertMin, alertMax };
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const result = validate();
    if (Object.keys(result.errors).length) {
      setErrors(result.errors);
      return;
    }

    setSaving(true);
    setFormError('');
    setErrors({});
    const payload = {
      device_name: form.device_name.trim(),
      device_type: form.device_type,
      location: form.location.trim(),
      latitude: result.latitude,
      longitude: result.longitude,
      sensor_type: form.sensor_type.trim().toLowerCase(),
      unit: form.unit.trim(),
      alert_min: result.alertMin,
      alert_max: result.alertMax,
      department: form.department ? Number(form.department) : null,
    };
    if (!editing) payload.device_id = form.device_id.trim();

    try {
      const response = editing
        ? await api.patch(`/iot/devices/${device.device_id}/`, payload)
        : await api.post('/iot/devices/', payload);
      onSaved(response.data, editing ? 'Device updated.' : 'Device registered.');
      onClose();
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      setErrors(fieldErrors);
      setFormError(
        fieldErrors.detail ||
          fieldErrors.non_field_errors ||
          (Object.keys(fieldErrors).length === 0
            ? getErrorMessage(error, 'Unable to save this device right now.')
            : 'Please fix the highlighted fields.'),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={editing ? 'Edit device' : 'Register IoT device'}
      description={
        editing
          ? `Update configuration for ${device?.device_name || device?.device_id}.`
          : 'Register a sensor so readings published over MQTT are accepted and monitored.'
      }
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="device-form" loading={saving} icon={editing ? Save : Cpu}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Register device'}
          </Button>
        </>
      }
    >
      <form id="device-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {formError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {formError}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Device ID"
            value={form.device_id}
            onChange={updateField('device_id')}
            error={errors.device_id}
            placeholder="e.g. aqi-central-01"
            disabled={editing}
            hint={
              editing
                ? 'Device IDs are fixed because MQTT topics use them.'
                : 'Letters, digits, - and _ only. Used in the MQTT topic.'
            }
            autoComplete="off"
            required={!editing}
          />
          <Input
            label="Device name"
            value={form.device_name}
            onChange={updateField('device_name')}
            error={errors.device_name}
            placeholder="e.g. Central Market Air Quality Sensor"
            maxLength={150}
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Device type"
            value={form.device_type}
            onChange={updateField('device_type')}
            error={errors.device_type}
            required
          >
            {DEVICE_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Input
            label="Location / installation site"
            value={form.location}
            onChange={updateField('location')}
            error={errors.location}
            placeholder="e.g. Central Market, MG Road"
            maxLength={255}
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Latitude (optional)"
            type="number"
            step="any"
            min={-90}
            max={90}
            value={form.latitude}
            onChange={updateField('latitude')}
            error={errors.latitude}
            placeholder="e.g. 22.5726"
          />
          <Input
            label="Longitude (optional)"
            type="number"
            step="any"
            min={-180}
            max={180}
            value={form.longitude}
            onChange={updateField('longitude')}
            error={errors.longitude}
            placeholder="e.g. 88.3639"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Primary measurement & thresholds
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <Input
                label="Sensor type"
                value={form.sensor_type}
                onChange={updateField('sensor_type')}
                error={errors.sensor_type}
                placeholder="e.g. aqi, noise_db, water_level_cm"
                list="iot-sensor-presets"
                autoComplete="off"
                required
              />
              <datalist id="iot-sensor-presets">
                {SENSOR_PRESETS.map((preset) => (
                  <option key={preset.value} value={preset.value}>
                    {preset.label}
                  </option>
                ))}
              </datalist>
              <p className="mt-1.5 text-xs text-slate-500">
                Threshold alerts apply to readings of this sensor type.
              </p>
            </div>
            <Input
              label="Unit"
              value={form.unit}
              onChange={updateField('unit')}
              error={errors.unit}
              placeholder="e.g. AQI, dB, cm"
              maxLength={20}
            />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Input
              label="Minimum alert threshold (optional)"
              type="number"
              step="any"
              value={form.alert_min}
              onChange={updateField('alert_min')}
              error={errors.alert_min}
              placeholder="Alert below this value"
            />
            <Input
              label="Maximum alert threshold (optional)"
              type="number"
              step="any"
              value={form.alert_max}
              onChange={updateField('alert_max')}
              error={errors.alert_max}
              placeholder="Alert above this value"
            />
          </div>
        </div>

        <Select
          label="Responsible department (optional)"
          value={form.department}
          onChange={updateField('department')}
          error={errors.department}
          hint="Used for routing and reporting context; any authority officer can view device telemetry."
        >
          <option value="">No department</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
              {department.is_active === false ? ' (inactive)' : ''}
            </option>
          ))}
        </Select>

        <div className="rounded-xl border border-brand-100 bg-brand-50/70 px-3.5 py-3 text-xs leading-relaxed text-brand-900">
          <span className="font-semibold">MQTT topic pattern:</span>{' '}
          <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-[11px]">
            &lt;prefix&gt;/devices/&lt;device_id&gt;/readings
          </code>{' '}
          and{' '}
          <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-[11px]">
            .../status
          </code>
          . New devices start offline until a reading or status message arrives over MQTT.
        </div>
      </form>
    </Modal>
  );
}
