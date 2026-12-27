import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserRound,
} from 'lucide-react';
import api, { getErrorMessage, getFieldErrors, toQuery } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { Checkbox, Input, Textarea } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import Pagination from '../../components/ui/Pagination.jsx';

const PAGE_SIZE = 20;
const EMPTY_FORM = {
  name: '',
  code: '',
  description: '',
  contact_email: '',
  contact_phone: '',
  is_active: true,
};

export default function DepartmentsPage() {
  const { toast } = useToast();
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 350);
  const [page, setPage] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [count, setCount] = useState(0);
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

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/departments/${toQuery({ page, search })}`);
      setDepartments(response.data.results || []);
      setCount(response.data.count || 0);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load departments right now.'));
      setDepartments([]);
      setCount(0);
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (department) => {
    setEditing(department);
    setForm({
      name: department.name || '',
      code: department.code || '',
      description: department.description || '',
      contact_email: department.contact_email || '',
      contact_phone: department.contact_phone || '',
      is_active: department.is_active,
    });
    setFormErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const updateField = (field) => (event) => {
    const value = field === 'is_active' ? event.target.checked : event.target.value;
    setForm((current) => ({
      ...current,
      [field]: field === 'code' && typeof value === 'string' ? value.toUpperCase() : value,
    }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Department name must be at least 2 characters.';
    if (!/^[A-Z0-9_-]{2,20}$/.test(form.code.trim().toUpperCase())) {
      nextErrors.code = 'Code must be 2–20 characters: uppercase letters, digits, hyphens or underscores.';
    }
    if (form.contact_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact_email.trim())) {
      nextErrors.contact_email = 'Enter a valid contact email address.';
    }
    if (Object.keys(nextErrors).length) {
      setFormErrors(nextErrors);
      return;
    }

    setSaving(true);
    setFormError('');
    setFormErrors({});
    const payload = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      description: form.description.trim(),
      contact_email: form.contact_email.trim(),
      contact_phone: form.contact_phone.trim(),
      is_active: form.is_active,
    };
    try {
      if (editing) {
        await api.patch(`/departments/${editing.id}/`, payload);
        toast.success(`Department “${payload.name}” updated.`);
      } else {
        await api.post('/departments/', payload);
        toast.success(`Department “${payload.name}” created.`);
      }
      setFormOpen(false);
      loadDepartments();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setFormErrors(fieldErrors);
      setFormError(
        fieldErrors.detail ||
          fieldErrors.non_field_errors ||
          (Object.keys(fieldErrors).length === 0
            ? getErrorMessage(err, 'Unable to save this department right now.')
            : 'Please fix the highlighted fields.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const openDelete = (department) => {
    setDeleting(department);
    setDeleteError('');
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await api.delete(`/departments/${deleting.id}/`);
      toast.success(`Department “${deleting.name}” deleted.`);
      setDeleting(null);
      if (departments.length === 1 && page > 1) setPage(page - 1);
      else loadDepartments();
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Unable to delete this department.'));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Departments</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">
            Create the teams that handle civic complaints. Active departments can receive assignments
            and can be linked to authority officers, categories and IoT devices.
          </p>
        </div>
        <Button icon={Plus} onClick={openCreate} className="shrink-0">
          New department
        </Button>
      </div>

      <div className="card-surface p-4">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search departments by name, code or description…"
            className="input-base pl-9"
            aria-label="Search departments"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        {loading && departments.length === 0 ? (
          <LoadingState label="Loading departments…" className="py-16" />
        ) : error ? (
          <ErrorState message={error} onRetry={loadDepartments} className="m-5 border-0" />
        ) : departments.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={search ? 'No departments match your search' : 'No departments yet'}
            description={
              search
                ? 'Try a different name or code.'
                : 'Start by creating the departments that will receive and resolve civic complaints.'
            }
            action={
              search ? (
                <Button variant="outline" size="sm" onClick={() => setSearchInput('')}>
                  Clear search
                </Button>
              ) : (
                <Button icon={Plus} size="sm" onClick={openCreate}>
                  Create the first department
                </Button>
              )
            }
            className="m-5 border-0 bg-transparent"
          />
        ) : (
          <>
            <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-5 py-3 font-semibold">Department</th>
                    <th className="px-3 py-3 font-semibold">Contact</th>
                    <th className="px-3 py-3 text-center font-semibold">Officers</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-3 py-3 font-semibold">Created</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departments.map((department) => (
                    <tr key={department.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <div className="flex items-start gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                            <Building2 className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{department.name}</p>
                            <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                              {department.code}
                            </span>
                            {department.description && (
                              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                                {department.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-4 text-xs text-slate-600">
                        {department.contact_email ? (
                          <span className="flex items-center gap-1.5">
                            <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            <span className="break-all">{department.contact_email}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">No email</span>
                        )}
                        {department.contact_phone && (
                          <span className="mt-1 flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            {department.contact_phone}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-4 text-center">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                          {department.officers_count}
                        </span>
                      </td>
                      <td className="px-3 py-4">
                        <Badge tone={department.is_active ? 'civic' : 'slate'} dot>
                          {department.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-3 py-4 text-xs text-slate-500">
                        {formatDate(department.created_at)}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(department)}
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-brand-50 hover:text-brand-700"
                            aria-label={`Edit ${department.name}`}
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDelete(department)}
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-700"
                            aria-label={`Delete ${department.name}`}
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              count={count}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      {/* Create / edit modal */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit department' : 'New department'}
        description={
          editing
            ? 'Update the department’s details or temporarily deactivate it.'
            : 'Add a team that can be assigned complaints and authority officers.'
        }
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="department-form" loading={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create department'}
            </Button>
          </>
        }
      >
        <form id="department-form" onSubmit={handleSave} className="space-y-4" noValidate>
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
              {formError}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
            <Input
              label="Department name"
              placeholder="e.g. Roads & Infrastructure"
              value={form.name}
              onChange={updateField('name')}
              error={formErrors.name}
              maxLength={120}
              required
            />
            <Input
              label="Code"
              placeholder="e.g. ROADS"
              value={form.code}
              onChange={updateField('code')}
              error={formErrors.code}
              hint="Uppercase, 2–20 characters."
              maxLength={20}
              required
            />
          </div>
          <Textarea
            label="Description (optional)"
            rows={3}
            placeholder="What is this department responsible for?"
            value={form.description}
            onChange={updateField('description')}
            error={formErrors.description}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Contact email (optional)"
              type="email"
              placeholder="roads@city.gov"
              value={form.contact_email}
              onChange={updateField('contact_email')}
              error={formErrors.contact_email}
            />
            <Input
              label="Contact phone (optional)"
              placeholder="+91 80 1234 5678"
              value={form.contact_phone}
              onChange={updateField('contact_phone')}
              error={formErrors.contact_phone}
              maxLength={30}
            />
          </div>
          <Checkbox
            label="Active department"
            description="Inactive departments stay visible in history but cannot receive new assignments."
            checked={form.is_active}
            onChange={updateField('is_active')}
          />
        </form>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        open={Boolean(deleting)}
        onClose={() => !deleteBusy && setDeleting(null)}
        title="Delete department"
        description={deleting ? `Are you sure you want to delete “${deleting.name}”?` : ''}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={deleteBusy}>
              Cancel
            </Button>
            <Button variant="danger" icon={Trash2} loading={deleteBusy} onClick={confirmDelete}>
              {deleteBusy ? 'Deleting…' : 'Delete department'}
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
            Departments referenced by complaints, officers, categories or IoT devices cannot be
            deleted to protect historical records. If deletion is blocked, edit the department and
            mark it as inactive instead.
          </p>
          <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
            This action cannot be undone.
          </p>
        </div>
      </Modal>
    </div>
  );
}
