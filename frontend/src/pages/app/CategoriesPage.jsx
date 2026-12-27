import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Check,
  Pencil,
  Plus,
  Search,
  Tags,
  Trash2,
} from 'lucide-react';
import api, { getErrorMessage, getFieldErrors, toQuery } from '../../lib/api.js';
import {
  CATEGORY_COLOR_PRESETS,
  CATEGORY_ICON_PRESETS,
} from '../../lib/constants.js';
import { useToast } from '../../context/ToastContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import CategoryIcon from '../../components/ui/CategoryIcon.jsx';
import { Checkbox, Input, Select, Textarea } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';

const EMPTY_FORM = {
  name: '',
  description: '',
  color: '#2563EB',
  icon: 'clipboard-list',
  default_department: '',
  is_active: true,
};

function prettifyIcon(name) {
  return name
    .split('-')
    .map((part) => (part.length <= 2 ? part : part[0].toUpperCase() + part.slice(1)))
    .join(' ');
}

export default function CategoriesPage() {
  const { toast } = useToast();
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 300);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/departments/?page_size=100')
      .then((response) => {
        if (active) setDepartments(response.data.results || response.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/categories/${toQuery({ search })}`);
      setCategories(response.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load categories right now.'));
      setCategories([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (category) => {
    setEditing(category);
    setForm({
      name: category.name || '',
      description: category.description || '',
      color: (category.color || '#2563EB').toUpperCase(),
      icon: category.icon || 'clipboard-list',
      default_department: category.default_department ? String(category.default_department) : '',
      is_active: category.is_active,
    });
    setFormErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const updateField = (field) => (event) => {
    const value = field === 'is_active' ? event.target.checked : event.target.value;
    setForm((current) => ({
      ...current,
      [field]: field === 'color' && typeof value === 'string' ? value.toUpperCase() : value,
    }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Category name must be at least 2 characters.';
    if (!/^#[0-9A-F]{6}$/.test(form.color)) nextErrors.color = 'Choose a valid hex color.';
    if (Object.keys(nextErrors).length) {
      setFormErrors(nextErrors);
      return;
    }

    setSaving(true);
    setFormError('');
    setFormErrors({});
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      color: form.color,
      icon: form.icon,
      default_department: form.default_department ? Number(form.default_department) : null,
      is_active: form.is_active,
    };
    try {
      if (editing) {
        await api.patch(`/categories/${editing.id}/`, payload);
        toast.success(`Category “${payload.name}” updated.`);
      } else {
        await api.post('/categories/', payload);
        toast.success(`Category “${payload.name}” created.`);
      }
      setFormOpen(false);
      loadCategories();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setFormErrors(fieldErrors);
      setFormError(
        fieldErrors.detail ||
          fieldErrors.non_field_errors ||
          (Object.keys(fieldErrors).length === 0
            ? getErrorMessage(err, 'Unable to save this category right now.')
            : 'Please fix the highlighted fields.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await api.delete(`/categories/${deleting.id}/`);
      toast.success(`Category “${deleting.name}” deleted.`);
      setDeleting(null);
      loadCategories();
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Unable to delete this category.'));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Categories</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">
            Organise the types of issues citizens can report. Each category has a colour and icon
            used across the complaint lists, charts and maps.
          </p>
        </div>
        <Button icon={Plus} onClick={openCreate} className="shrink-0">
          New category
        </Button>
      </div>

      <div className="card-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search categories…"
            className="input-base pl-9"
            aria-label="Search categories"
          />
        </div>
        <p className="text-xs text-slate-500">
          {loading ? 'Loading…' : `${categories.length} categor${categories.length === 1 ? 'y' : 'ies'}`}
        </p>
      </div>

      {loading && categories.length === 0 ? (
        <Card>
          <LoadingState label="Loading categories…" className="py-16" />
        </Card>
      ) : error ? (
        <ErrorState message={error} onRetry={loadCategories} />
      ) : categories.length === 0 ? (
        <Card>
          <EmptyState
            icon={Tags}
            title={search ? 'No categories match your search' : 'No categories yet'}
            description={
              search
                ? 'Try a different search term.'
                : 'Create categories so citizens can describe the issues they report.'
            }
            action={
              search ? (
                <Button variant="outline" size="sm" onClick={() => setSearchInput('')}>
                  Clear search
                </Button>
              ) : (
                <Button icon={Plus} size="sm" onClick={openCreate}>
                  Create a category
                </Button>
              )
            }
            className="border-0 bg-transparent"
          />
        </Card>
      ) : (
        <div className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
          {categories.map((category) => (
            <Card key={category.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: `${category.color || '#2563EB'}1A`,
                      color: category.color || '#2563EB',
                    }}
                  >
                    <CategoryIcon name={category.icon} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-slate-900">{category.name}</h2>
                    <p className="truncate font-mono text-[11px] text-slate-400">{category.slug}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone={category.is_active ? 'civic' : 'slate'} dot>
                        {category.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: category.color || '#2563EB' }}
                          aria-hidden="true"
                        />
                        {category.color || '#2563EB'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(category)}
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-brand-50 hover:text-brand-700"
                    aria-label={`Edit ${category.name}`}
                    title="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleting(category);
                      setDeleteError('');
                    }}
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-700"
                    aria-label={`Delete ${category.name}`}
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-slate-500">
                {category.description || 'No description provided.'}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="truncate">
                    {category.default_department_name || 'No default department'}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                  {category.complaint_count} complaint{category.complaint_count === 1 ? '' : 's'}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / edit modal */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit category' : 'New category'}
        description={
          editing
            ? 'Update how this category appears to citizens and officers.'
            : 'Add a new type of civic issue citizens can report.'
        }
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="category-form" loading={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create category'}
            </Button>
          </>
        }
      >
        <form id="category-form" onSubmit={handleSave} className="space-y-4" noValidate>
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
            <Input
              label="Category name"
              placeholder="e.g. Street Lighting"
              value={form.name}
              onChange={updateField('name')}
              error={formErrors.name}
              maxLength={100}
              required
            />
            <Select
              label="Icon"
              value={form.icon}
              onChange={updateField('icon')}
              error={formErrors.icon}
            >
              {CATEGORY_ICON_PRESETS.map((icon) => (
                <option key={icon} value={icon}>
                  {prettifyIcon(icon)}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: `${form.color}1A`, color: form.color }}
            >
              <CategoryIcon name={form.icon} className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {form.name.trim() || 'Category preview'}
              </p>
              <p className="text-xs text-slate-500">This is how the category badge will look.</p>
            </div>
          </div>

          <Textarea
            label="Description (optional)"
            rows={2}
            placeholder="Help citizens understand which issues belong in this category."
            value={form.description}
            onChange={updateField('description')}
            error={formErrors.description}
          />

          <div>
            <p className="label-text">Colour</p>
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORY_COLOR_PRESETS.map((color) => {
                const selected = form.color === color.toUpperCase();
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => {
                      setForm((current) => ({ ...current, color: color.toUpperCase() }));
                      setFormErrors((current) => ({ ...current, color: undefined }));
                    }}
                    className={`flex h-8 w-8 items-center justify-center rounded-full ring-2 ring-offset-2 transition ${
                      selected ? 'ring-slate-900' : 'ring-transparent hover:ring-slate-300'
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={`Use colour ${color}`}
                    aria-pressed={selected}
                  >
                    {selected && <Check className="h-4 w-4 text-white" aria-hidden="true" />}
                  </button>
                );
              })}
              <label className="ml-1 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm hover:bg-slate-50">
                <input
                  type="color"
                  value={/^#[0-9A-F]{6}$/.test(form.color) ? form.color : '#2563EB'}
                  onChange={updateField('color')}
                  className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  aria-label="Custom colour"
                />
                Custom {form.color}
              </label>
            </div>
            {formErrors.color && (
              <p className="mt-1.5 text-xs font-medium text-rose-600">{formErrors.color}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Default department (optional)"
              value={form.default_department}
              onChange={updateField('default_department')}
              error={formErrors.default_department}
              hint="Shown as a hint when administrators triage complaints."
            >
              <option value="">No default department</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                  {department.is_active === false ? ' (inactive)' : ''}
                </option>
              ))}
            </Select>
            <div className="flex items-end pb-2">
              <Checkbox
                label="Active category"
                description="Inactive categories are hidden from new complaint forms."
                checked={form.is_active}
                onChange={updateField('is_active')}
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Delete modal */}
      <Modal
        open={Boolean(deleting)}
        onClose={() => !deleteBusy && setDeleting(null)}
        title="Delete category"
        description={deleting ? `Are you sure you want to delete “${deleting.name}”?` : ''}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={deleteBusy}>
              Cancel
            </Button>
            <Button variant="danger" icon={Trash2} loading={deleteBusy} onClick={confirmDelete}>
              {deleteBusy ? 'Deleting…' : 'Delete category'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          {deleteError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
              {deleteError}
            </div>
          )}
          <p>
            Categories that are used by existing complaints cannot be deleted so that complaint
            history stays intact. If deletion is blocked, edit the category and mark it as inactive
            instead.
          </p>
          <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
            This action cannot be undone.
          </p>
        </div>
      </Modal>
    </div>
  );
}
