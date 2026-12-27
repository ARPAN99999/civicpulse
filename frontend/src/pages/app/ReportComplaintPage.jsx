import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Info,
  MapPin,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../lib/api.js';
import { formatFileSize } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button, { buttonStyles } from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import { Input, Select, Textarea } from '../../components/ui/Form.jsx';
import LocationPicker from '../../components/map/LocationPicker.jsx';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_NAME = /\.(jpe?g|png|webp)$/i;

const INITIAL_FORM = {
  category: '',
  title: '',
  description: '',
  address: '',
  area: '',
};

function validatePhoto(file) {
  if (!file) return '';
  const typeOk = ALLOWED_TYPES.includes(file.type) || ALLOWED_NAME.test(file.name);
  if (!typeOk) return 'Photo must be a JPG, PNG or WebP image.';
  if (file.size > MAX_PHOTO_BYTES) {
    return `Photo is ${formatFileSize(file.size)}. The maximum allowed size is 5 MB.`;
  }
  return '';
}

export default function ReportComplaintPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const fileInputRef = useRef(null);
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [form, setForm] = useState(INITIAL_FORM);
  const [location, setLocation] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const previewUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const loadCategories = () => {
    setCategoriesLoading(true);
    setCategoriesError('');
    api
      .get('/categories/')
      .then((response) => {
        const active = (response.data || []).filter((category) => category.is_active !== false);
        setCategories(active);
      })
      .catch((error) => {
        setCategoriesError(getErrorMessage(error, 'Unable to load complaint categories.'));
      })
      .finally(() => setCategoriesLoading(false));
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const selectedCategory = categories.find((category) => String(category.id) === String(form.category));

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const choosePhoto = (file) => {
    if (!file) return;
    const message = validatePhoto(file);
    if (message) {
      setPhotoError(message);
      setPhoto(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setPhotoError('');
    setPhoto(file);
    setErrors((current) => ({ ...current, photo: undefined }));
  };

  const removePhoto = () => {
    setPhoto(null);
    setPhotoError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validate = () => {
    const next = {};
    if (!form.category) next.category = 'Please choose a category.';
    if (form.title.trim().length < 5) next.title = 'Title must be at least 5 characters long.';
    if (form.title.trim().length > 160) next.title = 'Title must be at most 160 characters.';
    if (form.description.trim().length < 10) {
      next.description = 'Please describe the issue in at least 10 characters.';
    }
    if (form.address.trim().length < 3) next.address = 'Please enter the nearest address or landmark.';
    if (!location) next.location = 'Please pin the exact location on the map.';
    if (photo) {
      const message = validatePhoto(photo);
      if (message) next.photo = message;
    }
    return next;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setFormError('Please fix the highlighted fields before submitting.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      const data = new FormData();
      data.append('category', form.category);
      data.append('title', form.title.trim());
      data.append('description', form.description.trim());
      data.append('address', form.address.trim());
      data.append('area', form.area.trim());
      data.append('latitude', String(location.lat));
      data.append('longitude', String(location.lng));
      if (photo) data.append('photo', photo);

      const response = await api.post('/complaints/', data);
      toast.success(
        `Complaint ${response.data.complaint_id} was submitted. We’ll notify you as it progresses.`,
      );
      navigate(`/app/complaints/${response.data.complaint_id}`, { replace: true });
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      const mapped = { ...fieldErrors };
      if (fieldErrors.latitude || fieldErrors.longitude) {
        mapped.location = fieldErrors.latitude || fieldErrors.longitude;
      }
      if (fieldErrors.detail) {
        setFormError(fieldErrors.detail);
      } else if (fieldErrors.non_field_errors) {
        setFormError(fieldErrors.non_field_errors);
      } else if (Object.keys(mapped).length === 0) {
        setFormError(getErrorMessage(error, 'Unable to submit your complaint right now.'));
      } else {
        setFormError('Please fix the highlighted fields and try again.');
      }
      setErrors(mapped);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand-700">New complaint</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Report a civic issue
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">
            Give authorities a clear picture of the problem. Add a photo and mark the exact spot on
            the map so the right team can act quickly.
          </p>
        </div>
        <Link
          to="/app/complaints"
          className={buttonStyles({ variant: 'outline', size: 'sm', className: 'hidden shrink-0 sm:inline-flex' })}
        >
          Cancel
        </Link>
      </div>

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          {/* Issue details */}
          <Card className="p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <Info className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold text-slate-900">Issue details</h2>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <Select
                  label="Category"
                  value={form.category}
                  onChange={updateField('category')}
                  error={errors.category}
                  required
                  disabled={categoriesLoading}
                >
                  <option value="">
                    {categoriesLoading ? 'Loading categories…' : 'Select the type of issue'}
                  </option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
                {categoriesError && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    <span>{categoriesError}</span>
                    <button type="button" onClick={loadCategories} className="font-semibold underline">
                      Retry
                    </button>
                  </div>
                )}
                {selectedCategory?.description && (
                  <p className="mt-2 text-xs text-slate-500">{selectedCategory.description}</p>
                )}
              </div>

              <Input
                label="Title"
                placeholder="e.g. Large pothole near the bus stop on MG Road"
                value={form.title}
                onChange={updateField('title')}
                error={errors.title}
                maxLength={160}
                hint={`${form.title.length}/160 characters`}
                required
              />

              <Textarea
                label="Description"
                placeholder="What is the issue? Where exactly is it? How long has it been like this? Include any details that will help the team fix it."
                value={form.description}
                onChange={updateField('description')}
                error={errors.description}
                rows={5}
                maxLength={5000}
                required
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Address or landmark"
                  placeholder="e.g. 14 MG Road, opposite the metro station"
                  value={form.address}
                  onChange={updateField('address')}
                  error={errors.address}
                  required
                />
                <Input
                  label="Area / ward (optional)"
                  placeholder="e.g. Indiranagar"
                  value={form.area}
                  onChange={updateField('area')}
                  error={errors.area}
                  hint="Used for area-wise statistics and hotspots."
                />
              </div>
            </div>
          </Card>

          {/* Photo */}
          <Card className="p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <Camera className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Photo evidence (optional)</h2>
                <p className="text-xs text-slate-500">JPG, PNG or WebP · up to 5 MB</p>
              </div>
            </div>

            <div className="mt-5">
              {photo && previewUrl ? (
                <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <img
                    src={previewUrl}
                    alt="Selected complaint photo preview"
                    className="max-h-80 w-full object-contain"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">{photo.name}</p>
                      <p className="text-xs text-slate-500">{formatFileSize(photo.size)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        icon={ImagePlus}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Replace
                      </Button>
                      <Button variant="danger-outline" size="sm" icon={Trash2} onClick={removePhoto}>
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    choosePhoto(event.dataTransfer.files?.[0]);
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
                    dragging
                      ? 'border-brand-400 bg-brand-50'
                      : photoError || errors.photo
                        ? 'border-rose-300 bg-rose-50/50'
                        : 'border-slate-200 bg-slate-50/60 hover:border-brand-300 hover:bg-brand-50/40'
                  }`}
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-brand-700 shadow-sm ring-1 ring-slate-200">
                    <ImagePlus className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="mt-3 text-sm font-medium text-slate-700">
                    Drag and drop a photo here, or{' '}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="font-semibold text-brand-700 underline-offset-2 hover:underline"
                    >
                      browse files
                    </button>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    A clear photo helps officers understand and prioritise the issue.
                  </p>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => choosePhoto(event.target.files?.[0])}
              />
              {(photoError || errors.photo) && (
                <p className="mt-2 text-xs font-medium text-rose-600">{photoError || errors.photo}</p>
              )}
            </div>
          </Card>

          {/* Location */}
          <Card className="p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Exact location</h2>
                <p className="text-xs text-slate-500">
                  Required · powered by OpenStreetMap
                </p>
              </div>
            </div>

            <div className="mt-5">
              <LocationPicker value={location} onChange={(value) => {
                setLocation(value);
                setErrors((current) => ({ ...current, location: undefined, latitude: undefined, longitude: undefined }));
              }} height={340} />
            </div>

            {errors.location && (
              <p className="mt-2 text-xs font-medium text-rose-600">{errors.location}</p>
            )}
            {location ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-civic-200 bg-civic-50/70 px-3.5 py-2.5 text-xs text-civic-900">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-4 w-4 text-civic-700" aria-hidden="true" />
                  Pin set at {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                </span>
                <button
                  type="button"
                  onClick={() => setLocation(null)}
                  className="inline-flex items-center gap-1 font-semibold text-civic-800 hover:underline"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear pin
                </button>
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                Tip: zoom in before clicking so the pin lands on the exact spot. You can drag the pin
                afterwards to fine-tune it.
              </p>
            )}
          </Card>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
            <Link to="/app/complaints" className={buttonStyles({ variant: 'outline' })}>
              Cancel
            </Link>
            <Button type="submit" size="lg" loading={submitting} icon={Send}>
              {submitting ? 'Submitting complaint…' : 'Submit complaint'}
            </Button>
          </div>
        </div>

        {/* Guidance sidebar */}
        <aside className="space-y-4">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900">What happens after you submit</h3>
            <ol className="mt-4 space-y-4">
              {[
                {
                  title: 'Unique complaint ID',
                  text: 'You’ll receive an ID like CP-2026-8F3A2B1C to track the issue.',
                },
                {
                  title: 'Triage and assignment',
                  text: 'An administrator routes it to the responsible department and officer.',
                },
                {
                  title: 'Updates along the way',
                  text: 'You’ll get in-app notifications at every status change.',
                },
                {
                  title: 'You verify the fix',
                  text: 'Once marked resolved, confirm the fix or reopen it if the problem persists.',
                },
              ].map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[11px] font-bold text-white">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-slate-800">{step.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="bg-slate-900 p-5 text-white">
            <ShieldCheck className="h-5 w-5 text-civic-400" aria-hidden="true" />
            <h3 className="mt-3 text-sm font-semibold">Your privacy is protected</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              The public map shows complaint details such as category, title and approximate location,
              but never your name, email or phone number. Only officers handling your complaint can
              see your contact details.
            </p>
          </Card>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs leading-relaxed text-amber-900">
            <p className="font-semibold">For emergencies</p>
            <p className="mt-1">
              CivicPulse is for non-emergency civic issues. For immediate danger to life or property,
              contact your local emergency services directly.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
