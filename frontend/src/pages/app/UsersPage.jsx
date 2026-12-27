import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  UserPlus,
  Users as UsersIcon,
  X,
} from 'lucide-react';
import api, { getErrorMessage, getFieldErrors, toQuery } from '../../lib/api.js';
import { ROLE_LABELS } from '../../lib/constants.js';
import { formatDate, initials } from '../../lib/format.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { Checkbox, Input, Select } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import Pagination from '../../components/ui/Pagination.jsx';

const PAGE_SIZE = 20;
const EMPTY_FORM = {
  full_name: '',
  email: '',
  phone: '',
  role: 'AUTHORITY',
  department: '',
  password: '',
  is_active: true,
};

const ROLE_TONES = { CITIZEN: 'brand', AUTHORITY: 'civic', ADMIN: 'violet' };

export default function UsersPage() {
  const { user: currentUser, refreshUser } = useAuth();
  const { toast } = useToast();
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 350);
  const [filters, setFilters] = useState({ role: '', department: '', is_active: '' });
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [departments, setDepartments] = useState([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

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

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(
        `/auth/users/${toQuery({
          page,
          search,
          role: filters.role,
          department: filters.department,
          is_active: filters.is_active,
        })}`,
      );
      setUsers(response.data.results || []);
      setCount(response.data.count || 0);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load users right now.'));
      setUsers([]);
      setCount(0);
    } finally {
      setLoading(false);
    }
  }, [page, search, filters]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    setPage(1);
  }, [search, filters]);

  const activeFilterCount =
    Object.values(filters).filter(Boolean).length + (searchInput.trim() ? 1 : 0);

  const clearFilters = () => {
    setSearchInput('');
    setFilters({ role: '', department: '', is_active: '' });
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, department: '' });
    setFormErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (target) => {
    setEditing(target);
    setForm({
      full_name: target.full_name || '',
      email: target.email || '',
      phone: target.phone || '',
      role: target.role || 'CITIZEN',
      department: target.department ? String(target.department) : '',
      password: '',
      is_active: target.is_active,
    });
    setFormErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const editingSelf = Boolean(editing && currentUser && editing.id === currentUser.id);

  const updateField = (field) => (event) => {
    const value = field === 'is_active' ? event.target.checked : event.target.value;
    setForm((current) => {
      const next = { ...current, [field]: value };
      if (field === 'role' && value !== 'AUTHORITY') next.department = '';
      return next;
    });
    setFormErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (form.full_name.trim().length < 2) nextErrors.full_name = 'Full name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (form.role === 'AUTHORITY' && !form.department) {
      nextErrors.department = 'Authority officers must belong to a department.';
    }
    if (!editing && form.password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters long.';
    }
    if (editing && form.password && form.password.length < 8) {
      nextErrors.password = 'New password must be at least 8 characters long.';
    }
    if (Object.keys(nextErrors).length) {
      setFormErrors(nextErrors);
      return;
    }

    setSaving(true);
    setFormError('');
    setFormErrors({});
    const payload = {
      full_name: form.full_name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      role: form.role,
      department: form.role === 'AUTHORITY' && form.department ? Number(form.department) : null,
      is_active: form.is_active,
    };
    if (form.password) payload.password = form.password;

    try {
      if (editing) {
        await api.patch(`/auth/users/${editing.id}/`, payload);
        toast.success(`User “${payload.full_name}” updated.`);
        if (editing.id === currentUser?.id) {
          // Keep the header/profile in sync if the admin edited their own details.
          refreshUser().catch(() => {});
        }
      } else {
        await api.post('/auth/users/', payload);
        toast.success(
          `${ROLE_LABELS[payload.role] || 'User'} account created for ${payload.full_name}.`,
        );
      }
      setFormOpen(false);
      loadUsers();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setFormErrors(fieldErrors);
      setFormError(
        fieldErrors.detail ||
          fieldErrors.non_field_errors ||
          (Object.keys(fieldErrors).length === 0
            ? getErrorMessage(err, 'Unable to save this user right now.')
            : 'Please fix the highlighted fields.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const departmentName = (id) => departments.find((dept) => dept.id === id)?.name;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Users & officers
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">
            Register authority officers and manage access. Public sign-ups always create citizen
            accounts; use this page to provision officers and administrators.
          </p>
        </div>
        <Button icon={UserPlus} onClick={openCreate} className="shrink-0">
          Register user
        </Button>
      </div>

      <div className="card-surface p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search name, email or phone…"
              className="input-base pl-9"
              aria-label="Search users"
            />
          </div>
          <div className="md:col-span-2">
            <Select
              value={filters.role}
              onChange={(event) => setFilters((current) => ({ ...current, role: event.target.value }))}
              aria-label="Filter by role"
            >
              <option value="">All roles</option>
              <option value="CITIZEN">Citizens</option>
              <option value="AUTHORITY">Authority officers</option>
              <option value="ADMIN">Administrators</option>
            </Select>
          </div>
          <div className="md:col-span-3">
            <Select
              value={filters.department}
              onChange={(event) =>
                setFilters((current) => ({ ...current, department: event.target.value }))
              }
              aria-label="Filter by department"
            >
              <option value="">All departments</option>
              <option value="none">No department</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-2">
            <Select
              value={filters.is_active}
              onChange={(event) =>
                setFilters((current) => ({ ...current, is_active: event.target.value }))
              }
              aria-label="Filter by account status"
            >
              <option value="">Any status</option>
              <option value="true">Active only</option>
              <option value="false">Inactive only</option>
            </Select>
          </div>
          <div className="flex items-center md:col-span-1 md:justify-end">
            {activeFilterCount > 0 && (
              <Button variant="ghost" size="sm" icon={X} onClick={clearFilters}>
                Clear
              </Button>
            )}
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          {loading ? (
            'Updating results…'
          ) : (
            <>
              <span className="font-semibold text-slate-700">{count}</span> user
              {count === 1 ? '' : 's'} found
              {activeFilterCount > 0 ? ` · ${activeFilterCount} active filter${activeFilterCount === 1 ? '' : 's'}` : ''}
            </>
          )}
        </p>
      </div>

      <Card className="overflow-hidden">
        {loading && users.length === 0 ? (
          <LoadingState label="Loading users…" className="py-16" />
        ) : error ? (
          <ErrorState message={error} onRetry={loadUsers} className="m-5 border-0" />
        ) : users.length === 0 ? (
          <EmptyState
            icon={UsersIcon}
            title={activeFilterCount > 0 ? 'No users match your filters' : 'No users yet'}
            description={
              activeFilterCount > 0
                ? 'Try clearing some filters or searching for a different name or email.'
                : 'Register the first user or officer to get started.'
            }
            action={
              activeFilterCount > 0 ? (
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button icon={UserPlus} size="sm" onClick={openCreate}>
                  Register user
                </Button>
              )
            }
            className="m-5 border-0 bg-transparent"
          />
        ) : (
          <>
            <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-5 py-3 font-semibold">User</th>
                    <th className="px-3 py-3 font-semibold">Role</th>
                    <th className="px-3 py-3 font-semibold">Department</th>
                    <th className="px-3 py-3 font-semibold">Phone</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-3 py-3 font-semibold">Joined</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((account) => (
                    <tr key={account.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
                            {initials(account.full_name, account.email)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">
                              {account.full_name || '—'}
                              {account.id === currentUser?.id && (
                                <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="truncate text-xs text-slate-500">{account.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <Badge tone={ROLE_TONES[account.role] || 'slate'}>
                          {account.role_display || ROLE_LABELS[account.role] || account.role}
                        </Badge>
                      </td>
                      <td className="px-3 py-3.5 text-xs text-slate-600">
                        {account.department_name || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-3 py-3.5 text-xs text-slate-600">
                        {account.phone || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-3 py-3.5">
                        <Badge tone={account.is_active ? 'civic' : 'rose'} dot>
                          {account.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-3 py-3.5 text-xs text-slate-500">
                        {formatDate(account.date_joined)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(account)}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-brand-50 hover:text-brand-700"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} count={count} onPageChange={setPage} />
          </>
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit user' : 'Register user'}
        description={
          editing
            ? 'Update account details, role, department or active status. Accounts are deactivated, never deleted.'
            : 'Create an account for an authority officer, administrator or another citizen.'
        }
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="user-form"
              loading={saving}
              icon={editing ? ShieldCheck : UserPlus}
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create account'}
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSave} className="space-y-4" noValidate>
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Full name"
              value={form.full_name}
              onChange={updateField('full_name')}
              error={formErrors.full_name}
              placeholder="e.g. Ananya Rao"
              autoComplete="off"
              required
            />
            <Input
              label="Email address"
              type="email"
              value={form.email}
              onChange={updateField('email')}
              error={formErrors.email}
              placeholder="officer@city.gov"
              autoComplete="off"
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Role"
              value={form.role}
              onChange={updateField('role')}
              error={formErrors.role}
              disabled={editingSelf}
              hint={editingSelf ? 'You cannot change your own role.' : undefined}
              required
            >
              <option value="CITIZEN">Citizen</option>
              <option value="AUTHORITY">Authority officer</option>
              <option value="ADMIN">Administrator</option>
            </Select>
            <Select
              label={form.role === 'AUTHORITY' ? 'Department' : 'Department (not applicable)'}
              value={form.department}
              onChange={updateField('department')}
              error={formErrors.department}
              disabled={form.role !== 'AUTHORITY'}
              hint={
                form.role === 'AUTHORITY'
                  ? 'Required for authority officers.'
                  : 'Only authority officers belong to a department.'
              }
              required={form.role === 'AUTHORITY'}
            >
              <option value="">
                {form.role === 'AUTHORITY' ? 'Select a department' : 'Not applicable'}
              </option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                  {department.is_active === false ? ' (inactive)' : ''}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Phone number (optional)"
              value={form.phone}
              onChange={updateField('phone')}
              error={formErrors.phone}
              maxLength={20}
              placeholder="+91 98765 43210"
              autoComplete="off"
            />
            <Input
              label={editing ? 'New password (optional)' : 'Temporary password'}
              type="password"
              value={form.password}
              onChange={updateField('password')}
              error={formErrors.password}
              placeholder={editing ? 'Leave blank to keep current password' : 'At least 8 characters'}
              autoComplete="new-password"
              hint={
                editing
                  ? 'Only fill this in if the user needs a new password.'
                  : 'Share this securely; the user can change it after signing in.'
              }
              required={!editing}
            />
          </div>

          {form.role === 'AUTHORITY' && form.department && !departmentName(Number(form.department)) && (
            <p className="text-xs text-amber-700">The selected department could not be verified.</p>
          )}

          <Checkbox
            label="Active account"
            description={
              editingSelf
                ? 'You cannot deactivate your own account.'
                : 'Inactive users cannot sign in. Their existing complaints and history are kept.'
            }
            checked={form.is_active}
            onChange={updateField('is_active')}
            disabled={editingSelf}
          />

          {form.role === 'AUTHORITY' && (
            <div className="flex items-start gap-2.5 rounded-xl bg-civic-50 px-3.5 py-3 text-xs leading-relaxed text-civic-900">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-civic-700" aria-hidden="true" />
              Authority officers can see and update complaints assigned to them or to their department.
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
