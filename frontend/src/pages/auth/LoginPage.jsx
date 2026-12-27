import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import AuthShell from '../../components/layout/AuthShell.jsx';
import Button from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Form.jsx';
import { getErrorMessage, getFieldErrors } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!form.email.trim()) nextErrors.email = 'Email is required.';
    if (!form.password) nextErrors.password = 'Password is required.';
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      const user = await login(form);
      toast.success(`Welcome back, ${user.full_name || user.email}.`);
      const from = location.state?.from;
      const target = from ? `${from.pathname}${from.search || ''}` : '/app';
      navigate(target, { replace: true });
    } catch (error) {
      const fieldErrors = getFieldErrors(error);
      setErrors(fieldErrors);
      const status = error.response?.status;
      if (status === 401 || status === 403) {
        setFormError('Incorrect email or password. Please try again.');
      } else {
        setFormError(getErrorMessage(error, 'Unable to sign in right now. Please try again.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell badge="Welcome back">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Sign in to CivicPulse</h2>
        <p className="mt-2 text-sm text-slate-500">
          Access your dashboard to report issues, track progress or manage resolutions.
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
          <div>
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
          </div>
          <div>
            <div className="relative">
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={form.password}
                onChange={updateField('password')}
                error={errors.password || errors.detail}
                required
                className="pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-2.5 top-[34px] rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button type="submit" size="lg" fullWidth loading={submitting} icon={Lock}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          New to CivicPulse?{' '}
          <Link to="/register" className="font-semibold text-brand-700 hover:text-brand-900">
            Create a citizen account
          </Link>
        </p>

        <div className="mt-8 rounded-xl border border-slate-200 bg-white/70 px-4 py-3.5 text-xs leading-relaxed text-slate-500">
          <p className="flex items-start gap-2">
            <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            Authority officers and administrators: use the work email and password provided by your
            CivicPulse administrator. Need access? Contact your municipal coordinator.
          </p>
        </div>
      </div>
    </AuthShell>
  );
}
