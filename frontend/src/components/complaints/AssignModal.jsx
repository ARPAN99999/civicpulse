import { useEffect, useState } from 'react';
import { AlertCircle, Building2, UserCheck } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../lib/api.js';
import { PRIORITY_OPTIONS } from '../../lib/constants.js';
import Button from '../ui/Button.jsx';
import Modal from '../ui/Modal.jsx';
import { Select, Textarea } from '../ui/Form.jsx';

export default function AssignModal({ open, onClose, complaint, onUpdated }) {
  const [departments, setDepartments] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);
  const [officersLoading, setOfficersLoading] = useState(false);
  const [departmentsError, setDepartmentsError] = useState('');
  const [form, setForm] = useState({ department: '', assigned_officer: '', priority: 'MEDIUM', note: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !complaint) return undefined;
    let active = true;
    setForm({
      department: complaint.department?.id ? String(complaint.department.id) : '',
      assigned_officer: complaint.assigned_officer?.id ? String(complaint.assigned_officer.id) : '',
      priority: complaint.priority || 'MEDIUM',
      note: '',
    });
    setErrors({});
    setFormError('');
    setOfficers([]);
    setDepartmentsLoading(true);
    setDepartmentsError('');
    api
      .get('/departments/?is_active=true&page_size=100')
      .then((response) => {
        if (!active) return;
        setDepartments(response.data.results || response.data || []);
      })
      .catch((error) => {
        if (active) setDepartmentsError(getErrorMessage(error, 'Unable to load departments.'));
      })
      .finally(() => {
        if (active) setDepartmentsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, complaint]);

  useEffect(() => {
    if (!open || !form.department) {
      setOfficers([]);
      return undefined;
    }
    let active = true;
    setOfficersLoading(true);
    api
      .get(`/auth/users/?role=AUTHORITY&is_active=true&department=${form.department}&page_size=100`)
      .then((response) => {
        if (active) setOfficers(response.data.results || []);
      })
      .catch(() => {
        if (active) setOfficers([]);
      })
      .finally(() => {
        if (active) setOfficersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, form.department]);

  const selectedDepartment = departments.find((dept) => String(dept.id) === String(form.department));

  const handleDepartmentChange = (event) => {
    const nextDepartment = event.target.value;
    setForm((current) => ({
      ...current,
      department: nextDepartment,
      assigned_officer: '',
    }));
    setErrors((current) => ({ ...current, department: undefined, assigned_officer: undefined }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.department) {
      setErrors({ department: 'Please choose a department.' });
      return;
    }
    setSubmitting(true);
    setFormError('');
    setErrors({});
    try {
      const response = await api.post(`/complaints/${complaint.complaint_id}/assign/`, {
        department: Number(form.department),
        assigned_officer: form.assigned_officer ? Number(form.assigned_officer) : null,
        priority: form.priority,
        note: form.note.trim(),
      });
      onUpdated(response.data, form.assigned_officer ? 'Complaint assigned successfully.' : 'Complaint assigned to the department.');
      onClose();
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      setErrors(fieldErrors);
      setFormError(
        fieldErrors.detail ||
          fieldErrors.status ||
          fieldErrors.non_field_errors ||
          (Object.keys(fieldErrors).length === 0
            ? getErrorMessage(error, 'Unable to assign this complaint right now.')
            : 'Please fix the highlighted fields.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={complaint?.department ? 'Reassign complaint' : 'Assign complaint'}
      description={`${complaint?.complaint_id || ''} · ${complaint?.title || ''}`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="assign-complaint-form" loading={submitting} icon={UserCheck}>
            {submitting ? 'Assigning…' : complaint?.department ? 'Update assignment' : 'Assign complaint'}
          </Button>
        </>
      }
    >
      <form id="assign-complaint-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {formError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {formError}
          </div>
        )}

        {departmentsError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
            {departmentsError}
          </div>
        )}

        {!departmentsLoading && !departmentsError && departments.length === 0 && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
            <Building2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              There are no active departments yet. Create one under{' '}
              <span className="font-semibold">Administration → Departments</span>, then come back to
              assign this complaint.
            </span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Department"
            id="assign-department"
            value={form.department}
            onChange={handleDepartmentChange}
            disabled={departmentsLoading}
            error={errors.department}
            hint={
              selectedDepartment
                ? `${selectedDepartment.officers_count} active officer${
                    selectedDepartment.officers_count === 1 ? '' : 's'
                  } in this department`
                : undefined
            }
            required
          >
            <option value="">
              {departmentsLoading ? 'Loading departments…' : 'Select a department'}
            </option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name} ({department.code})
              </option>
            ))}
          </Select>

          <Select
            label="Assign to officer (optional)"
            id="assign-officer"
            value={form.assigned_officer}
            onChange={(event) => {
              setForm((current) => ({ ...current, assigned_officer: event.target.value }));
              setErrors((current) => ({ ...current, assigned_officer: undefined }));
            }}
            disabled={!form.department || officersLoading}
            error={errors.assigned_officer}
            hint={
              !form.department
                ? 'Choose a department first.'
                : 'Leave unassigned to let any officer in the department pick it up.'
            }
          >
            <option value="">
              {officersLoading
                ? 'Loading officers…'
                : !form.department
                  ? 'Select a department first'
                  : officers.length === 0
                    ? 'No active officers in this department'
                    : 'Unassigned — department queue'}
            </option>
            {officers.map((officer) => (
              <option key={officer.id} value={officer.id}>
                {officer.full_name} ({officer.email})
              </option>
            ))}
          </Select>
        </div>

        <Select
          label="Priority"
          id="assign-priority"
          value={form.priority}
          onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}
          error={errors.priority}
        >
          {PRIORITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>

        <Textarea
          label="Note for the timeline (optional)"
          id="assign-note"
          rows={3}
          placeholder="e.g. Please inspect before the weekend rush. Duplicate of another nearby report."
          value={form.note}
          onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
          error={errors.note}
          maxLength={1000}
        />

        <div className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
          The assigned officer and the citizen are notified automatically. Assigning a complaint that
          is still <span className="font-semibold text-slate-700">Submitted</span> moves it to{' '}
          <span className="font-semibold text-slate-700">Under review</span>.
        </div>
      </form>
    </Modal>
  );
}
