import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  CalendarDays,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Save,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../lib/api.js';
import { ROLE_LABELS } from '../../lib/constants.js';
import { formatDate, initials } from '../../lib/format.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import Card, { CardHeader } from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { Input } from '../../components/ui/Form.jsx';

export default function ProfilePage() {
  const { user, role, updateProfile, changePassword } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({ full_name: '', phone: '' });
  const [profileErrors, setProfileErrors] = useState({});
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({
    current_password: '',
    new_password: '',
    new_password_confirm: '',
  });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setProfile({ full_name: user.full_name || '', phone: user.phone || '' });
    }
  }, [user]);

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (profile.full_name.trim().length < 2) {
      nextErrors.full_name = 'Full name must be at least 2 characters long.';
    }
    if (profile.phone.trim().length > 20) {
      nextErrors.phone = 'Phone number must be 20 characters or fewer.';
    }
    if (Object.keys(nextErrors).length) {
      setProfileErrors(nextErrors);
      return;
    }
    setSavingProfile(true);
    setProfileError('');
    setProfileErrors({});
    try {
      await updateProfile({ full_name: profile.full_name.trim(), phone: profile.phone.trim() });
      toast.success('Your profile has been updated.');
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      setProfileErrors(fieldErrors);
      setProfileError(
        fieldErrors.detail ||
          fieldErrors.non_field_errors ||
          (Object.keys(fieldErrors).length === 0
            ? getErrorMessage(error, 'Unable to update your profile right now.')
            : ''),
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!passwords.current_password) nextErrors.current_password = 'Enter your current password.';
    if (passwords.new_password.length < 8) {
      nextErrors.new_password = 'New password must be at least 8 characters long.';
    }
    if (passwords.new_password !== passwords.new_password_confirm) {
      nextErrors.new_password_confirm = 'New passwords do not match.';
    }
    if (Object.keys(nextErrors).length) {
      setPasswordErrors(nextErrors);
      return;
    }
    setSavingPassword(true);
    setPasswordError('');
    setPasswordErrors({});
    try {
      await changePassword(passwords);
      toast.success('Password updated. Please sign in again with your new password.');
      navigate('/login', { replace: true });
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      setPasswordErrors(fieldErrors);
      setPasswordError(
        fieldErrors.detail ||
          fieldErrors.non_field_errors ||
          (Object.keys(fieldErrors).length === 0
            ? getErrorMessage(error, 'Unable to change your password right now.')
            : ''),
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const displayName = user?.full_name || user?.email || '';
  const roleLabel = ROLE_LABELS[user?.role] || user?.role;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Profile & security</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Manage your personal details and keep your account secure.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[350px_minmax(0,1fr)]">
        {/* Summary */}
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="h-24 bg-gradient-to-br from-brand-700 via-brand-800 to-slate-900" />
            <div className="px-5 pb-5">
              <div className="-mt-10 flex h-20 w-20 items-center justify-center rounded-2xl bg-white text-2xl font-bold text-brand-800 shadow-card ring-4 ring-white">
                {initials(displayName, user?.email)}
              </div>
              <h2 className="mt-3 text-lg font-bold text-slate-900">{displayName}</h2>
              <p className="break-all text-sm text-slate-500">{user?.email}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge tone={user?.role === 'ADMIN' ? 'violet' : user?.role === 'AUTHORITY' ? 'civic' : 'brand'}>
                  {roleLabel}
                </Badge>
                {user?.is_active === false && <Badge tone="rose">Inactive</Badge>}
              </div>
              <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
                <div className="flex items-center gap-2.5 text-slate-600">
                  <Mail className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="min-w-0 break-all">{user?.email}</span>
                </div>
                {user?.department_name && (
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Building2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{user.department_name}</span>
                  </div>
                )}
                <div className="flex items-center gap-2.5 text-slate-600">
                  <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>Joined {formatDate(user?.date_joined)}</span>
                </div>
              </dl>
            </div>
          </Card>

          <div className="rounded-2xl border border-civic-200 bg-civic-50/70 p-5 text-sm text-civic-900">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-civic-700" aria-hidden="true" />
              <p className="font-semibold">Session security</p>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-civic-800/90">
              Your sign-in token is kept in memory only, while a secure, HTTP-only cookie renews your
              session. Changing your password signs out every active session.
            </p>
          </div>
        </div>

        {/* Forms */}
        <div className="space-y-5">
          <Card>
            <CardHeader title="Personal information" subtitle="Update how you appear to officers handling your complaints" icon={UserRound} />
            <form onSubmit={handleProfileSubmit} className="space-y-4 px-5 py-5" noValidate>
              {profileError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {profileError}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Full name"
                  value={profile.full_name}
                  onChange={(event) => {
                    setProfile((current) => ({ ...current, full_name: event.target.value }));
                    setProfileErrors((current) => ({ ...current, full_name: undefined }));
                  }}
                  error={profileErrors.full_name}
                  autoComplete="name"
                  required
                />
                <Input
                  label="Phone number (optional)"
                  value={profile.phone}
                  onChange={(event) => {
                    setProfile((current) => ({ ...current, phone: event.target.value }));
                    setProfileErrors((current) => ({ ...current, phone: undefined }));
                  }}
                  error={profileErrors.phone}
                  autoComplete="tel"
                  maxLength={20}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div>
                <p className="label-text">Email address</p>
                <div className="input-base flex items-center gap-2 bg-slate-50 text-slate-500">
                  <Mail className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  {user?.email}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Contact a CivicPulse administrator if your email address needs to change.
                </p>
              </div>
              <div className="flex justify-end">
                <Button type="submit" icon={Save} loading={savingProfile}>
                  {savingProfile ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <CardHeader
              title="Change password"
              subtitle="Choose a strong password of at least 8 characters"
              icon={KeyRound}
            />
            <form onSubmit={handlePasswordSubmit} className="space-y-4 px-5 py-5" noValidate>
              {passwordError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {passwordError}
                </div>
              )}
              <Input
                label="Current password"
                type="password"
                autoComplete="current-password"
                value={passwords.current_password}
                onChange={(event) => {
                  setPasswords((current) => ({ ...current, current_password: event.target.value }));
                  setPasswordErrors((current) => ({ ...current, current_password: undefined }));
                }}
                error={passwordErrors.current_password}
                required
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  value={passwords.new_password}
                  onChange={(event) => {
                    setPasswords((current) => ({ ...current, new_password: event.target.value }));
                    setPasswordErrors((current) => ({ ...current, new_password: undefined }));
                  }}
                  error={passwordErrors.new_password}
                  hint="Avoid common or entirely numeric passwords."
                  required
                />
                <Input
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  value={passwords.new_password_confirm}
                  onChange={(event) => {
                    setPasswords((current) => ({ ...current, new_password_confirm: event.target.value }));
                    setPasswordErrors((current) => ({ ...current, new_password_confirm: undefined }));
                  }}
                  error={passwordErrors.new_password_confirm}
                  required
                />
              </div>
              <div className="flex flex-col gap-3 rounded-xl bg-slate-50 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  You will be signed out of all devices after changing your password.
                </p>
                <Button type="submit" variant="secondary" loading={savingPassword} className="shrink-0">
                  {savingPassword ? 'Updating…' : 'Update password'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
