import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BellRing,
  Building2,
  Cpu,
  Database,
  Eye,
  HeartHandshake,
  Layers,
  Map,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { buttonStyles } from '../../components/ui/Button.jsx';

const VALUES = [
  {
    icon: Eye,
    title: 'Transparent by default',
    text: 'Residents can see what has been reported and how it is progressing through the public map and live platform statistics.',
  },
  {
    icon: ShieldCheck,
    title: 'Private where it matters',
    text: 'Public views never reveal who filed a complaint. Reporter details are only visible to the citizen and the officers handling the case.',
  },
  {
    icon: UserCheck,
    title: 'Citizen-verified outcomes',
    text: 'A complaint is not closed just because work was marked done. Citizens confirm the fix or reopen the issue with a note.',
  },
  {
    icon: HeartHandshake,
    title: 'Accountability built in',
    text: 'Every assignment and status change is recorded in an append-only timeline, so there is always a clear record of what happened.',
  },
];

const STACK = [
  {
    icon: Database,
    title: 'Backend',
    text: 'Django + Django REST Framework with PostgreSQL, JWT authentication (access token in memory, refresh token in an HttpOnly cookie) and role-based permissions.',
  },
  {
    icon: Layers,
    title: 'Frontend',
    text: 'React with Vite and Tailwind CSS, Axios, Recharts for analytics and Lucide icons — responsive on phones, tablets and desktops.',
  },
  {
    icon: Map,
    title: 'Maps',
    text: 'Leaflet with OpenStreetMap tiles for pinning complaints, choosing locations and exploring the public complaint map. No paid map APIs.',
  },
  {
    icon: Cpu,
    title: 'IoT & MQTT',
    text: 'MQTT-ready sensor ingestion (Mosquitto-compatible via Paho) with thresholds and alerts. Development and demo readings come from a clearly labelled simulator, not physical hardware.',
  },
];

export default function AboutPage() {
  return (
    <div>
      <section className="border-b border-slate-200 bg-gradient-to-b from-brand-50 to-white">
        <div className="container-page py-14 lg:py-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-semibold text-brand-800">
              About CivicPulse
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
              Better cities start with visible, answerable problems
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-600">
              CivicPulse is a civic issue reporting and resolution platform. It gives residents a
              simple way to report local problems and gives local government a structured workflow
              to assign, resolve and verify them — with transparency at every step.
            </p>
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.15fr] lg:items-start">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
              Our mission
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Close the feedback loop between citizens and local services
            </h2>
          </div>
          <div className="space-y-4 text-base leading-relaxed text-slate-600">
            <p>
              Too often, a pothole or a leaking pipe is reported through a phone call that disappears
              into a queue. Residents never learn what happened, and departments lack a clear view
              of what is pending, who owns it and how long resolutions take.
            </p>
            <p>
              CivicPulse replaces that gap with a shared workflow: every complaint gets a unique ID,
              a category, a map location, a responsible department and a timeline. Citizens receive
              in-app notifications when things change, and they have the final say on whether a fix
              actually worked.
            </p>
            <p>
              Departments and administrators get the operational picture — workloads, pending
              queues, resolution rates, area hotspots and optional IoT sensor monitoring — so
              effort goes where it is needed most.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-slate-50 py-16">
        <div className="container-page">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
              What guides us
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Principles behind the product
            </h2>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {VALUES.map((value) => {
              const Icon = value.icon;
              return (
                <div key={value.title} className="card-surface p-6">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900">{value.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{value.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
            Under the hood
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Modern, open and practical technology
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            CivicPulse is built with widely adopted open-source tools so it is easy to run, extend
            and audit.
          </p>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {STACK.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="card-surface flex gap-4 p-6">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.text}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-10 flex flex-col gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-6 sm:flex-row sm:items-start">
          <BellRing className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
          <div className="text-sm leading-relaxed text-amber-900">
            <p className="font-semibold">A note on IoT data</p>
            <p className="mt-1">
              The IoT monitoring module is fully wired for MQTT brokers and registered devices, but
              no physical sensor hardware is bundled. In development and demo environments, readings
              are generated by a software simulator and every simulated payload is labelled
              <code className="mx-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs">simulated: true</code>
              and marked in the dashboard. Platform statistics shown on this site are always loaded
              live from the CivicPulse API — never hardcoded.
            </p>
          </div>
        </div>
      </section>

      <section className="container-page pb-20">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-slate-900 px-6 py-10 text-white sm:flex-row sm:items-center sm:px-10">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">See what’s happening in your area</h2>
            <p className="mt-2 max-w-xl text-sm text-slate-300">
              Explore the public complaint map or create an account to report an issue yourself.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/map"
              className={buttonStyles({
                variant: 'outline',
                className: 'border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white',
              })}
            >
              Public map
            </Link>
            <Link to="/register" className={buttonStyles({ variant: 'primary' })}>
              Get started
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
