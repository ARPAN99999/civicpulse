import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ImagePlus, Save, Trash2 } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../lib/api.js';
import { formatFileSize } from '../../lib/format.js';
import Button from '../ui/Button.jsx';
import Modal from '../ui/Modal.jsx';
import { Input, Select, Textarea } from '../ui/Form.jsx';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_NAME = /\.(jpe?g|png|webp)$/i;

export default function EditComplaintModal({ open, onClose, complaint, onUpdated }) {
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    category: '',
    title: '',
    description: '',
    address: '',
    area: '',
  });
  const [photo, setPhoto] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const previewUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!open || !complaint) return undefined;
    let active = true;
    setForm({
      category: complaint.category?.id ? String(complaint.category.id) : '',
      title: complaint.title || '',
      description: complaint.description || '',
      address: complaint.address || '',
      area: complaint.area || '',
    });
    setPhoto(null);
    setErrors({});
    setFormError('');
    api
      .get('/categories/')
      .then((response) => {
        if (!active) return;
        const rows = (response.data || []).filter((category) => category.is_active !== false);
        if (
          complaint.category &&
          !rows.some((category) => category.id === complaint.category.id)
        ) {
          rows.unshift({ ...complaint.category, is_active: false });
        }
        setCategories(rows);
      })
      .catch(() => {
        if (active && complaint.category) setCategories([complaint.category]);
      });
    return () => {
      active = false;
    };
  }, [open, complaint]);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const choosePhoto = (file) => {
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type) && !ALLOWED_NAME.test(file.name)) {
      setErrors((current) => ({ ...current, photo: 'Photo must be a JPG, PNG or WebP image.' }));
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setErrors((current) => ({
        ...current,
        photo: `Photo is ${formatFileSize(file.size)}. The maximum allowed size is 5 MB.`,
      }));
      return;
    }
    setErrors((current) => ({ ...current, photo: undefined }));
    setPhoto(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!form.category) nextErrors.category = 'Please choose a category.';
    if (form.title.trim().length < 5) nextErrors.title = 'Title must be at least 5 characters long.';
    if (form.description.trim().length < 10) {
      nextErrors.description = 'Description must be at least 10 characters long.';
    }
    if (form.address.trim().length < 3) nextErrors.address = 'Please enter the address or nearest landmark.';
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormError('');
    setErrors({});
    try {
      const data = new FormData();
      data.append('category', form.category);
      data.append('title', form.title.trim());
      data.append('description', form.description.trim());
      data.append('address', form.address.trim());
      data.append('area', form.area.trim());
      if (photo) data.append('photo', photo);
      const response = await api.patch(`/complaints/${complaint.complaint_id}/`, data);
      onUpdated(response.data, 'Complaint details updated.');
      onClose();
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      setErrors(fieldErrors);
      setFormError(
        fieldErrors.detail ||
          fieldErrors.non_field_errors ||
          (Object.keys(fieldErrors).length === 0
            ? getErrorMessage(error, 'Unable to save your changes right now.')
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
      title="Edit complaint"
      description={`${complaint?.complaint_id || ''} · You can edit while the complaint is Submitted or Under review.`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="edit-complaint-form" loading={submitting} icon={Save}>
            {submitting ? 'Saving…' : 'Save changes'}
          </Button>
        </>
      }
    >
      <form id="edit-complaint-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {formError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {formError}
          </div>
        )}

        <Select
          label="Category"
          value={form.category}
          onChange={updateField('category')}
          error={errors.category}
          required
        >
          <option value="">Select a category</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
              {category.is_active === false ? ' (inactive)' : ''}
            </option>
          ))}
        </Select>

        <Input
          label="Title"
          value={form.title}
          onChange={updateField('title')}
          error={errors.title}
          maxLength={160}
          required
        />

        <Textarea
          label="Description"
          rows={5}
          value={form.description}
          onChange={updateField('description')}
          error={errors.description}
          maxLength={5000}
          required
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Address or landmark"
            value={form.address}
            onChange={updateField('address')}
            error={errors.address}
            required
          />
          <Input
            label="Area / ward (optional)"
            value={form.area}
            onChange={updateField('area')}
            error={errors.area}
          />
        </div>

        <div>
          <p className="label-text">Complaint photo</p>
          {photo && previewUrl ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              <img src={previewUrl} alt="New complaint preview" className="max-h-52 w-full object-contain" />
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-3.5 py-2.5">
                <p className="truncate text-xs text-slate-600">
                  {photo.name} · {formatFileSize(photo.size)}
                </p>
                <Button variant="danger-outline" size="sm" icon={Trash2} onClick={() => setPhoto(null)}>
                  Remove new photo
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-700 ring-1 ring-slate-200">
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-medium text-slate-700">
                    {complaint?.photo ? 'Keep the current photo or replace it' : 'Add a photo (optional)'}
                  </p>
                  <p className="text-xs text-slate-500">JPG, PNG or WebP · up to 5 MB</p>
                </div>
              </div>
              <label className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50">
                Choose photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(event) => choosePhoto(event.target.files?.[0])}
                />
              </label>
            </div>
          )}
          {errors.photo && <p className="mt-1.5 text-xs font-medium text-rose-600">{errors.photo}</p>}
        </div>
      </form>
    </Modal>
  );
}
