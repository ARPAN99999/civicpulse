import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import api, { getErrorMessage, toQuery } from '../../lib/api.js';
import { STATUS_META, STATUS_OPTIONS, STATUS_ORDER } from '../../lib/constants.js';
import { formatDate, truncate } from '../../lib/format.js';
import Badge, { StatusBadge } from '../../components/ui/Badge.jsx';
import Button, { buttonStyles } from '../../components/ui/Button.jsx';
import { Select } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import ComplaintMap from '../../components/map/ComplaintMap.jsx';

export default function PublicMapPage() {
  const [complaints, setComplaints] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [focusId, setFocusId] = useState(null);
  const [categoriesError, setCategoriesError] = useState(false);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(
        `/complaints/public-map/${toQuery({ status: statusFilter, category: categoryFilter })}`,
      );
      setComplaints(response.data.results || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load public complaints right now.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  useEffect(() => {
    let active = true;
    api
      .get('/categories/')
      .then((response) => {
        if (active) setCategories(response.data || []);
      })
      .catch(() => {
        if (active) setCategoriesError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return complaints;
    return complaints.filter((item) =>
      [item.complaint_id, item.title, item.area, item.address, item.category?.name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [complaints, search]);

  const activeFilters = Boolean(statusFilter || categoryFilter || search.trim());

  const clearFilters = () => {
    setStatusFilter('');
    setCategoryFilter('');
    setSearch('');
    setFocusId(null);
  };

  return (
    <div className="bg-slate-50">
      <div className="container-page py-8 lg:py-10">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
              Transparency map
            </p>
            <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Public complaint map
            </h1>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Explore civic issues reported across the city and see how they are progressing. Click
              a pin or a report to view details.
            </p>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-civic-200 bg-civic-50/70 px-4 py-3 text-xs leading-relaxed text-civic-900 lg:max-w-xs">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-civic-700" aria-hidden="true" />
            <span>
              Reporter identities and contact details are never shown. Only public complaint
              information appears here.
            </span>
          </div>
        </div>

        {/* Filters */}
        <div className="card-surface mt-6 p-4">
          <div className="grid gap-3 md:grid-cols-[1fr_200px_220px_auto]">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by ID, title, area or category…"
                className="input-base pl-9"
                aria-label="Search public complaints"
              />
            </div>
            <Select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setFocusId(null);
              }}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.filter((option) => option.value !== 'REJECTED').map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Select
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value);
                setFocusId(null);
              }}
              aria-label="Filter by category"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </Select>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                icon={RefreshCw}
                onClick={loadComplaints}
                loading={loading}
                className="flex-1 md:flex-none"
              >
                Refresh
              </Button>
              {activeFilters && (
                <Button variant="ghost" icon={X} onClick={clearFilters}>
                  Clear
                </Button>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span>
              Showing <span className="font-semibold text-slate-700">{filtered.length}</span> of{' '}
              <span className="font-semibold text-slate-700">{complaints.length}</span> public
              report{complaints.length === 1 ? '' : 's'}
            </span>
            <span className="text-slate-300">·</span>
            <span>Up to 500 most recent non-rejected complaints are available on this map.</span>
            {categoriesError && (
              <span className="text-amber-700">Category filter options could not be loaded.</span>
            )}
          </div>
        </div>

        {/* Map + list */}
        <div className="mt-6 grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* List */}
          <div className="order-2 flex min-h-0 flex-col lg:order-1 lg:max-h-[calc(100vh-11rem)]">
            <div className="card-surface flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-900">Reports</h2>
                {loading && <span className="text-xs text-slate-500">Updating…</span>}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {loading && complaints.length === 0 && <LoadingState label="Loading reports…" />}
                {!loading && error && (
                  <ErrorState message={error} onRetry={loadComplaints} className="border-0 bg-transparent" />
                )}
                {!loading && !error && filtered.length === 0 && (
                  <EmptyState
                    icon={MapPin}
                    title={complaints.length === 0 ? 'No public reports yet' : 'No reports match your filters'}
                    description={
                      complaints.length === 0
                        ? 'When citizens report civic issues, non-rejected complaints appear on this map.'
                        : 'Try clearing the search or choosing a different status or category.'
                    }
                    action={
                      activeFilters ? (
                        <Button variant="outline" size="sm" onClick={clearFilters}>
                          Clear filters
                        </Button>
                      ) : (
                        <Link to="/register" className={buttonStyles({ variant: 'primary', size: 'sm' })}>
                          Report an issue
                        </Link>
                      )
                    }
                    className="border-0 bg-transparent"
                  />
                )}
                <ul className="space-y-2">
                  {filtered.map((item) => {
                    const selected = String(focusId) === String(item.id);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setFocusId(selected ? null : item.id)}
                          className={`w-full rounded-xl border p-3.5 text-left transition ${
                            selected
                              ? 'border-brand-400 bg-brand-50/60 ring-1 ring-brand-300'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-slate-500">
                              {item.complaint_id}
                            </span>
                            <StatusBadge status={item.status} />
                          </div>
                          <p className="mt-1.5 text-sm font-semibold leading-snug text-slate-900">
                            {truncate(item.title, 80)}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: item.category?.color || '#94a3b8' }}
                                aria-hidden="true"
                              />
                              {item.category?.name || 'Uncategorised'}
                            </span>
                            {item.area && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" aria-hidden="true" />
                                {item.area}
                              </span>
                            )}
                            <span>Reported {formatDate(item.created_at)}</span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>

          {/* Map */}
          <div className="order-1 lg:order-2">
            <div className="relative lg:sticky lg:top-24">
              <ComplaintMap
                complaints={filtered}
                height={null}
                className="h-[420px] sm:h-[500px] lg:h-[calc(100vh-11rem)] lg:min-h-[540px]"
                focusId={focusId}
              />
              <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-card">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Legend
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
                  {STATUS_ORDER.filter((status) => status !== 'REJECTED').map((status) => (
                    <span key={status} className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: STATUS_META[status].dot }}
                        aria-hidden="true"
                      />
                      {STATUS_META[status].label}
                    </span>
                  ))}
                </div>
              </div>
              {loading && complaints.length === 0 && (
                <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-white/70">
                  <Badge tone="brand">Loading map data…</Badge>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
