import { Link } from 'react-router-dom';

export function LogoMark({ className = 'h-9 w-9' }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-900 text-white shadow-sm ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" fill="none" className="h-[62%] w-[62%]">
        <path
          d="M4 17h5.5l3-7.5L17 25l3-6h8"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export default function Logo({ to = '/', light = false, compact = false, className = '' }) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-2.5 rounded-lg ${className}`}
      aria-label="CivicPulse home"
    >
      <LogoMark className={compact ? 'h-8 w-8' : 'h-9 w-9'} />
      <span className="leading-tight">
        <span
          className={`block text-[17px] font-bold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}
        >
          Civic<span className={light ? 'text-brand-200' : 'text-brand-700'}>Pulse</span>
        </span>
        {!compact && (
          <span
            className={`block text-[10px] font-semibold uppercase tracking-[0.16em] ${
              light ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            Civic issue tracker
          </span>
        )}
      </span>
    </Link>
  );
}
