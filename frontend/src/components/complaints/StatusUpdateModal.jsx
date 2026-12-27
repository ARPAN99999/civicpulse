import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, X } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../lib/api.js';
import { STATUS_META, nextStatusOptions } from '../../lib/constants.js';
import { formatFileSize } from '../../lib/format.js';
import Button from '../ui/Button.jsx';
import Modal from '../ui/Modal.jsx';
import { Select, Textarea } from '../ui/Form.jsx';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_NAME = /\.(jpe?g|png|webp)$/i;

const STATUS_HELP = {
  UNDER_REVIEW: 'Use this when the complaint is being assessed or needs more investigation.',
  IN_PROGRESS: 'Use this when the responsible team has started working on the issue.',
  RESOLVED: 'Describe the work completed. The citizen will be asked to verify the fix.',
  REJECTED: 'Explain why this complaint cannot be handled. The citizen will see this reason.',
  REOPENED: 'Reopen the complaint so the department can revisit the issue.',
};

export default function StatusUpdateModal({ open, onClose, complaint, role, onUpdated }) {
  const options = useMemo(
    () => (complaint ? nextStatusOptions(complaint.status, role) : []),
    [complaint, role],
  );
  const [form, setForm] = useState({ status: '', note: '', photo: null });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [photoKey, setPhotoKey] = useState(0);

  useEffect(() => {
    if (!open || !complaint) return;
    const initialStatus = nextStatusOptions(complaint.status, role)[0] || '';
    setForm({ status: initialStatus, note: '', photo: null });
    setErrors({});
    setFormError('');
    setPhotoKey((key) => key + 1);
  }, [open, complaint, role]);

  const needsNote = form.status === 'RESOLVED' || form.status === 'REJECTED';
  const isResolving = form.status === 'RESOLVED';

  const handlePhoto = (file) => {
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type) && !ALLOWED_NAME.test(file.name)) {
      setErrors((current) => ({ ...current, resolution_photo: 'Photo must be a JPG, PNG or WebP image.' }));
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setErrors((current) => ({
        ...current,
        resolution_photo: `Photo is ${formatFileSize(file.size)}. The maximum allowed size is 5 MB.`,
      }));
      return;
    }
    setErrors((current) => ({ ...current, resolution_photo: undefined }));
    setForm((current) => ({ ...current, photo: file }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!form.status) nextErrors.status = 'Choose a new status.';
    const note = form.note.trim();
    if (form.status === 'RESOLVED' && note.length < 5) {
      nextErrors.note = 'Please add a resolution summary describing the work completed.';
    } else if (form.status === 'REJECTED' && note.length < 5) {
      nextErrors.note = 'Please provide a reason for rejecting this complaint.';
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormError('');
    setErrors({});
    try {
      const data = new FormData();
      data.append('status', form.status);
      data.append('note', note);
      if (form.photo) data.append('resolution_photo', form.photo);
      const response = await api.post(`/complaints/${complaint.complaint_id}/update-status/`, data);
      onUpdated(
        response.data,
        form.status === 'RESOLVED'
          ? 'Marked as resolved. The citizen has been asked to verify the fix.'
          : `Status updated to ${STATUS_META[form.status]?.label || form.status}.`,
      );
      onClose();
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      setErrors(fieldErrors);
      setFormError(
        fieldErrors.detail ||
          fieldErrors.non_field_errors ||
          fieldErrors.status ||
          (Object.keys(fieldErrors).length === 0
            ? getErrorMessage(error, 'Unable to update the complaint status right now.')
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
      title="Update complaint status"
      description={`${complaint?.complaint_id || ''} · currently ${STATUS_META[complaint?.status]?.label || complaint?.status || ''}`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="status-update-form" loading={submitting} icon={CheckCircle2}>
            {submitting ? 'Updating…' : 'Update status'}
          </Button>
        </>
      }
    >
      <form id="status-update-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {formError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {formError}
          </div>
        )}

        <div>
          <Select
            label="New status"
            id="status-update-select"
            value={form.status}
            onChange={(event) => {
              const status = event.target.value;
              setForm((current) => ({ ...current, status, photo: null }));
              setErrors({});
              setPhotoKey((key) => key + 1);
            }}
            error={errors.status}
            required
          >
            {options.map((status) => (
              <option key={status} value={status}>
                {STATUS_META[status]?.label || status}
              </option>
            ))}
          </Select>
          {STATUS_HELP[form.status] && (
            <p className="mt-1.5 text-xs text-slate-500">{STATUS_HELP[form.status]}</p>
          )}
        </div>

        <div>
          <Textarea
            label={isResolving ? 'Resolution summary' : form.status === 'REJECTED' ? 'Rejection reason' : 'Update note (optional)'}
            id="status-update-note"
            rows={4}
            placeholder={
              isResolving
                ? 'e.g. Pothole filled and resurfaced on 12 May. Area cleaned and traffic cones removed.'
                : form.status === 'REJECTED'
                  ? 'e.g. This location is outside the municipal boundary. Forwarded to the state roads authority.'
                  : 'Add context for the citizen and the timeline, e.g. inspection scheduled for tomorrow morning.'
            }
            value={form.note}
            onChange={(event) => {
              setForm((current) => ({ ...current, note: event.target.value }));
              setErrors((current) => ({ ...current, note: undefined }));
            }}
            error={errors.note}
            required={needsNote}
            maxLength={3000}
            hint={
              needsNote
                ? 'Required. Max 3,000 characters.'
                : 'Optional. Visible to the citizen in the complaint timeline.'
            }
          />
        </div>

        {isResolving && (
          <div>
            <p className="label-text">Resolution photo (optional)</p>
            {form.photo ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-700 ring-1 ring-slate-200">
                    <Camera className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{form.photo.name}</p>
                    <p className="text-xs text-slate-500">{formatFileSize(form.photo.size)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForm((current) => ({ ...current, photo: null }));
                    setPhotoKey((key) => key + 1);
                  }}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white hover:text-rose-600"
                  aria-label="Remove resolution photo"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <input
                key={photoKey}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => handlePhoto(event.target.files?.[0])}
                className="block w-full cursor-pointer rounded-lg border border-slate-300 bg-white text-sm text-slate-600 file:mr-3 file:cursor-pointer file:rounded-l-lg file:border-0 file:bg-slate-100 file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
              />
            )}
            {errors.resolution_photo && (
              <p className="mt-1.5 text-xs font-medium text-rose-600">{errors.resolution_photo}</p>
            )}
            <p className="mt-1.5 text-xs text-slate-500">
              JPG, PNG or WebP up to 5 MB. Photos of completed work build trust with citizens.
            </p>
          </div>
        )}

        {isResolving && (
          <div className="rounded-xl border border-civic-200 bg-civic-50/70 px-3.5 py-3 text-xs leading-relaxed text-civic-900">
            The citizen will be notified and asked to verify the resolution. If they disagree, they
            can reopen the complaint with a note and it returns to the department queue.
          </div>
        )}
      </form>
    </Modal>
  );
}
