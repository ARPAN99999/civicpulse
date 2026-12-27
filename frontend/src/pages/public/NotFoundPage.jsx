import { Link } from 'react-router-dom';
import { Compass, Home } from 'lucide-react';
import { buttonStyles } from '../../components/ui/Button.jsx';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <Compass className="h-7 w-7" aria-hidden="true" />
      </span>
      <p className="mt-6 text-sm font-semibold uppercase tracking-[0.2em] text-brand-700">404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Page not found</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
        The page you are looking for does not exist, may have moved, or you may not have access to
        it.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link to="/" className={buttonStyles({ variant: 'primary' })}>
          <Home className="h-4 w-4" aria-hidden="true" />
          Back to homepage
        </Link>
        <Link to="/map" className={buttonStyles({ variant: 'outline' })}>
          Public map
        </Link>
      </div>
    </div>
  );
}
