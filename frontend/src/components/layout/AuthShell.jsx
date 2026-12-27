import { Link } from 'react-router-dom';
import { ArrowLeft, BellRing, MapPinned, ShieldCheck } from 'lucide-react';
import Logo from '../ui/Logo.jsx';

const HIGHLIGHTS = [
  {
    icon: MapPinned,
    title: 'Pin issues precisely',
    text: 'Drop a pin on the map, add a photo and describe the problem in under a minute.',
  },
  {
    icon: BellRing,
    title: 'Follow every update',
    text: 'Get notified when your complaint is assigned, worked on, resolved and verified.',
  },
  {
    icon: ShieldCheck,
    title: 'Verify the fix',
    text: 'Only you can confirm a resolution — or reopen it if the problem is not really solved.',
  },
];

export default function AuthShell({ children, badge }) {
  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-slate-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-civic-500/20 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative">
          <Logo light to="/" />
        </div>
        <div className="relative max-w-lg">
          {badge && (
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-100">
              {badge}
            </span>
          )}
          <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight xl:text-4xl">
            Your city, improved one report at a time.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-brand-100/90">
            Report potholes, water leaks, broken streetlights and more. CivicPulse routes each
            issue to the right department and keeps you informed until it is fixed.
          </p>
          <ul className="mt-9 space-y-5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-brand-100 ring-1 ring-white/15">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-white">{item.title}</span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-brand-100/80">
                      {item.text}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="relative text-xs text-brand-200/70">
          Public complaint data never includes reporter identities.
        </p>
      </div>

      <div className="flex min-h-screen flex-col px-4 py-8 sm:px-8 lg:py-10">
        <div className="flex items-center justify-between lg:hidden">
          <Logo to="/" />
        </div>
        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-md">{children}</div>
        </div>
        <div className="mx-auto w-full max-w-md">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
