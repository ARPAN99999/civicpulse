import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BellRing,
  Building2,
  CheckCircle2,
  ClipboardList,
  Cpu,
  FilePlus2,
  Landmark,
  MapPin,
  MapPinned,
  ShieldCheck,
  Users,
} from 'lucide-react';
import api from '../../lib/api.js';
import { formatNumber } from '../../lib/format.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { buttonStyles } from '../../components/ui/Button.jsx';
import ComplaintMap from '../../components/map/ComplaintMap.jsx';
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from '../../lib/constants.js';

const STEPS = [
  {
    icon: FilePlus2,
    title: 'Report the issue',
    text: 'Describe the problem, add a photo and pin the exact location on the map.',
  },
  {
    icon: Building2,
    title: 'Routed to the right team',
    text: 'Administrators assign your complaint to the responsible department and officer.',
  },
  {
    icon: BellRing,
    title: 'Track progress live',
    text: 'Follow each status change and get notified as work begins and completes.',
  },
  {
    icon: ShieldCheck,
    title: 'Verify the resolution',
    text: 'Confirm the fix is complete — or reopen the complaint if the problem persists.',
  },
];

const AUDIENCES = [
  {
    icon: Users,
    title: 'For citizens',
    points: [
      'Report civic issues with photos and map pins',
      'Track status and full history in one place',
      'Verify resolutions or reopen unresolved issues',
    ],
  },
  {
    icon: Landmark,
    title: 'For authority officers',
    points: [
      'See complaints assigned to your department',
      'Update status, add notes and upload proof of work',
      'Monitor department workload and resolution times',
    ],
  },
  {
    icon: ClipboardList,
    title: 'For administrators',
    points: [
      'Manage departments, officers, categories and users',
      'Assign and prioritise complaints across departments',
      'Review analytics, area hotspots and IoT monitoring',
    ],
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState(false);
  const [mapComplaints, setMapComplaints] = useState([]);
  const [mapError, setMapError] = useState(false);
  const [mapLoading, setMapLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get('/public/stats/')
      .then((response) => {
        if (active) setStats(response.data);
      })
      .catch(() => {
        if (active) setStatsError(true);
      });
    api
      .get('/complaints/public-map/')
      .then((response) => {
        if (active) setMapComplaints(response.data.results || []);
      })
      .catch(() => {
        if (active) setMapError(true);
      })
      .finally(() => {
        if (active) setMapLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const statCards = [
    {
      label: 'Complaints reported',
      value: stats ? formatNumber(stats.total_complaints) : '—',
    },
    {
      label: 'Issues resolved',
      value: stats ? formatNumber(stats.resolved_complaints) : '—',
    },
    {
      label: 'Resolution rate',
      value: stats ? `${stats.resolution_rate}%` : '—',
    },
    {
      label: 'Areas covered',
      value: stats ? formatNumber(stats.areas_covered) : '—',
    },
  ];

  const reportLink = user ? '/app/complaints/new' : '/register';

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-50 via-white to-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, #bfd2fe 1px, transparent 0)',
            backgroundSize: '28px 28px',
            maskImage: 'linear-gradient(to bottom, black, transparent 75%)',
          }}
          aria-hidden="true"
        />
        <div className="container-page relative grid items-center gap-12 py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-semibold text-brand-800 shadow-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-civic-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-civic-500" />
              </span>
              Transparent civic issue tracking
            </span>
            <h1 className="mt-5 text-4xl font-bold leading-[1.12] tracking-tight text-slate-900 sm:text-5xl lg:text-[3.4rem]">
              Report civic issues.
              <span className="block bg-gradient-to-r from-brand-700 to-civic-600 bg-clip-text text-transparent">
                Track them to a real fix.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Potholes, water leaks, broken streetlights, uncollected waste — CivicPulse connects
              residents with the departments responsible for fixing local problems, with every step
              visible from report to verified resolution.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={reportLink} className={buttonStyles({ variant: 'primary', size: 'lg' })}>
                Report an issue
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/map" className={buttonStyles({ variant: 'outline', size: 'lg' })}>
                <MapPinned className="h-4 w-4" aria-hidden="true" />
                Explore the public map
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-civic-600" aria-hidden="true" />
                Free for citizens
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-civic-600" aria-hidden="true" />
                OpenStreetMap locations
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-civic-600" aria-hidden="true" />
                Reporter identities stay private
              </span>
            </div>
          </div>

          <div className="relative">
            <div className="card-surface overflow-hidden p-2.5 shadow-card-hover">
              <div className="flex items-center justify-between px-2.5 pb-2.5 pt-1">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold leading-tight text-slate-900">
                      Public complaint map
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {mapLoading
                        ? 'Loading live reports…'
                        : mapError
                          ? 'Live preview unavailable'
                          : `${mapComplaints.length} public report${mapComplaints.length === 1 ? '' : 's'} shown`}
                    </p>
                  </div>
                </div>
                <Link
                  to="/map"
                  className="text-xs font-semibold text-brand-700 transition hover:text-brand-900"
                >
                  Open full map →
                </Link>
              </div>
              <div className="relative">
                <ComplaintMap
                  complaints={mapComplaints.slice(0, 60)}
                  height={360}
                  center={DEFAULT_MAP_CENTER}
                  zoom={DEFAULT_MAP_ZOOM - 1}
                />
                {!mapLoading && !mapError && mapComplaints.length === 0 && (
                  <div className="pointer-events-none absolute inset-x-4 top-4 z-10 rounded-xl border border-brand-100 bg-white/95 px-4 py-3 text-center text-sm text-slate-600 shadow-card">
                    No public reports yet. Be the first to report an issue in your area.
                  </div>
                )}
                {mapError && (
                  <div className="pointer-events-none absolute inset-x-4 top-4 z-10 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">
                    The live map preview could not be loaded. Open the public map to try again.
                  </div>
                )}
              </div>
            </div>
            <div className="absolute -bottom-5 -left-3 hidden rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card-hover sm:block">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Live data
              </p>
              <p className="text-sm font-semibold text-slate-900">
                Real reports from the CivicPulse API
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Real stats */}
      <section className="border-y border-slate-200 bg-white">
        <div className="container-page grid grid-cols-2 gap-6 py-8 lg:grid-cols-4">
          {statCards.map((item) => (
            <div key={item.label}>
              <p className="text-3xl font-bold tracking-tight text-slate-900">{item.value}</p>
              <p className="mt-1 text-sm text-slate-500">{item.label}</p>
            </div>
          ))}
        </div>
        {statsError && (
          <div className="container-page pb-4">
            <p className="text-xs text-slate-400">
              Platform statistics are temporarily unavailable. They are loaded live from the
              CivicPulse API — nothing here is hardcoded.
            </p>
          </div>
        )}
      </section>

      {/* How it works */}
      <section className="container-page py-16 lg:py-24">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
            How CivicPulse works
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            From first report to verified fix
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Every complaint follows a clear, auditable lifecycle. You always know who is handling
            your issue and what happens next.
          </p>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="card-surface relative p-6 transition hover:-translate-y-0.5 hover:shadow-card-hover"
              >
                <span className="absolute right-5 top-5 text-4xl font-bold text-slate-100">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.text}</p>
              </div>
            );
          })}
        </div>
        <div className="mt-8">
          <Link
            to="/how-it-works"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 transition hover:text-brand-900"
          >
            See the full complaint lifecycle
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Audiences */}
      <section className="bg-slate-900 py-16 text-white lg:py-24">
        <div className="container-page">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-300">
              One platform, three perspectives
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Built for citizens, officers and administrators
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              Everyone gets a focused workspace with the tools they need — and nothing they don’t.
            </p>
          </div>
          <div className="mt-10 grid gap-5 lg:grid-cols-3">
            {AUDIENCES.map((audience) => {
              const Icon = audience.icon;
              return (
                <div
                  key={audience.title}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-sm"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-500/20 text-brand-200 ring-1 ring-white/10">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-white">{audience.title}</h3>
                  <ul className="mt-4 space-y-2.5">
                    {audience.points.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-sm text-slate-300">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-civic-400"
                          aria-hidden="true"
                        />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Highlights */}
      <section className="container-page py-16 lg:py-24">
        <div className="grid gap-5 md:grid-cols-3">
          <div className="card-surface p-6">
            <MapPinned className="h-6 w-6 text-brand-700" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-slate-900">Maps without paid APIs</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Locations and public transparency maps are powered by Leaflet and OpenStreetMap
              tiles — no proprietary map keys required.
            </p>
          </div>
          <div className="card-surface p-6">
            <BellRing className="h-6 w-6 text-brand-700" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-slate-900">Nobody gets left in the dark</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              In-app notifications keep citizens and officers aligned at every assignment,
              status change and resolution.
            </p>
          </div>
          <div className="card-surface p-6">
            <Cpu className="h-6 w-6 text-brand-700" aria-hidden="true" />
            <h3 className="mt-4 text-base font-semibold text-slate-900">Civic sensing, ready to grow</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              An MQTT-ready IoT module monitors air quality, water level, noise and more. Demo
              readings come from a clearly labelled software simulator.
            </p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container-page pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-800 via-brand-700 to-civic-700 px-6 py-12 text-center text-white sm:px-12 sm:py-16">
          <div
            className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-3xl"
            aria-hidden="true"
          />
          <h2 className="relative mx-auto max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
            Spotted something that needs fixing?
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-base text-brand-50/90">
            It takes less than a minute to report. Your report gets routed to the right team and
            you decide when it’s truly resolved.
          </p>
          <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={reportLink}
              className={buttonStyles({
                variant: 'secondary',
                size: 'lg',
                className: 'bg-white text-brand-800 hover:bg-brand-50 focus-visible:ring-white',
              })}
            >
              {user ? 'Report a civic issue' : 'Create your free account'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/map"
              className={buttonStyles({
                variant: 'outline',
                size: 'lg',
                className: 'border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white',
              })}
            >
              View public complaints
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
