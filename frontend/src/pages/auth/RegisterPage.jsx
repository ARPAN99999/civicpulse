import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, UserPlus } from 'lucide-react';
import AuthShell from '../../components/layout/AuthShell.jsx';
import Button from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Form.jsx';
import { getErrorMessage, getFieldErrors } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const { register } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    password_confirm: '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const validate = () => {
    const nextErrors = {};
    if (form.full_name.trim().length < 2) {
      nextErrors.full_name = 'Please enter your full name (at least 2 characters).';
    }
    if (!EMAIL_PATTERN.test(form.email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (form.phone.trim() && form.phone.trim().length > 20) {
      nextErrors.phone = 'Phone number must be 20 characters or fewer.';
    }
    if (form.password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters long.';
    }
    if (form.password !== form.password_confirm) {
      nextErrors.password_confirm = 'Passwords do not match.';
    }
    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      await register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        password_confirm: form.password_confirm,
      });
      toast.success('Your citizen account is ready. Welcome to CivicPulse!');
      navigate('/app', { replace: true });
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      if (fieldErrors.non_field_errors) {
        setFormError(fieldErrors.non_field_errors);
      } else if (Object.keys(fieldErrors).length === 0) {
        setFormError(getErrorMessage(error, 'Unable to create your account right now.'));
      }
      setErrors(fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell badge="Join your community">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Create your citizen account</h2>
        <p className="mt-2 text-sm text-slate-500">
          Report civic issues, follow their progress and verify when they are fixed.
        </p>

        {formError && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <Input
            label="Full name"
            autoComplete="name"
            placeholder="e.g. Priya Sharma"
            value={form.full_name}
            onChange={updateField('full_name')}
            error={errors.full_name}
            required
          />
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={updateField('email')}
            error={errors.email}
            required
          />
          <Input
            label="Phone number (optional)"
            type="tel"
            autoComplete="tel"
            placeholder="+91 98765 43210"
            value={form.phone}
            onChange={updateField('phone')}
            error={errors.phone}
            hint="Used only to help authorities contact you about your complaints."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="relative">
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={form.password}
                onChange={updateField('password')}
                error={errors.password}
                required
              />
            </div>
            <Input
              label="Confirm password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Repeat password"
              value={form.password_confirm}
              onChange={updateField('password_confirm')}
              error={errors.password_confirm}
              required
            />
          </div>
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-800"
          >
            {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showPassword ? 'Hide passwords' : 'Show passwords'}
          </button>
          <p className="text-xs leading-relaxed text-slate-500">
            Use at least 8 characters and avoid common or entirely numeric passwords. Public
            sign-up creates a citizen account; authority and admin roles are assigned by an
            administrator.
          </p>

          <Button type="submit" size="lg" fullWidth loading={submitting} icon={UserPlus}>
            {submitting ? 'Creating account…' : 'Create account'}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-900">
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
