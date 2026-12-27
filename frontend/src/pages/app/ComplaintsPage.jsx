import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ClipboardList,
  Filter,
  MapPin,
  PlusCircle,
  Search,
  X,
} from 'lucide-react';
import api, { getErrorMessage, toQuery } from '../../lib/api.js';
import {
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
  STATUS_ORDER,
} from '../../lib/constants.js';
import { formatDate, timeAgo, truncate } from '../../lib/format.js';
import { useAuth } from '../../context/AuthContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import Button, { buttonStyles } from '../../components/ui/Button.jsx';
import { PriorityBadge, StatusBadge } from '../../components/ui/Badge.jsx';
import { Select } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import Pagination from '../../components/ui/Pagination.jsx';

const PAGE_SIZE = 20;

const EMPTY_FILTERS = {
  status: '',
  category: '',
  priority: '',
  department: '',
  assigned_to: '',
  ordering: 'newest',
};

export default function ComplaintsPage() {
  const { role } = useAuth();
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, 350);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [complaints, setComplaints] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const requestSeq = useRef(0);

  useEffect(() => {
    let active = true;
    api
      .get('/categories/')
      .then((response) => {
        if (active) setCategories(response.data || []);
      })
      .catch(() => {});
    if (role === 'ADMIN') {
      api
        .get('/departments/?page_size=100')
        .then((response) => {
          if (active) setDepartments(response.data.results || response.data || []);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [role]);

  // Reset to page 1 whenever the query inputs change.
  useEffect(() => {
    setPage(1);
  }, [search, filters]);

  const loadComplaints = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError('');
    try {
      const response = await api.get(
        `/complaints/${toQuery({
          page,
          search,
          status: filters.status,
          category: filters.category,
          priority: filters.priority,
          department: filters.department,
          assigned_to: filters.assigned_to,
          ordering: filters.ordering,
        })}`,
      );
      if (seq !== requestSeq.current) return;
      setComplaints(response.data.results || []);
      setCount(response.data.count || 0);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(getErrorMessage(err, 'Unable to load complaints right now.'));
      setComplaints([]);
      setCount(0);
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [page, search, filters]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  const activeFilterCount = useMemo(() => {
    return (
      Object.entries(filters).filter(([key, value]) => key !== 'ordering' && value).length +
      (searchInput.trim() ? 1 : 0)
    );
  }, [filters, searchInput]);

  const updateFilter = (key) => (event) => {
    setFilters((current) => ({ ...current, [key]: event.target.value }));
  };

  const clearFilters = () => {
    setSearchInput('');
    setFilters(EMPTY_FILTERS);
  };

  const heading =
    role === 'CITIZEN' ? 'My complaints' : role === 'AUTHORITY' ? 'Complaint queue' : 'All complaints';
  const subheading =
    role === 'CITIZEN'
      ? 'Every issue you have reported, with live status and resolution progress.'
      : role === 'AUTHORITY'
        ? 'Complaints assigned to you or your department. Search, filter and act on what matters most.'
        : 'Every complaint across the city. Search, filter, assign and monitor progress.';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{heading}</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">{subheading}</p>
        </div>
        {role !== 'AUTHORITY' && (
          <Link to="/app/complaints/new" className={buttonStyles({ variant: 'primary', className: 'shrink-0' })}>
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Report an issue
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="card-surface p-4">
        <div className="grid gap-3 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search ID, title, description, area…"
              className="input-base pl-9"
              aria-label="Search complaints"
            />
          </div>
          <div className="lg:col-span-2">
            <Select value={filters.status} onChange={updateFilter('status')} aria-label="Filter by status">
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select value={filters.category} onChange={updateFilter('category')} aria-label="Filter by category">
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select value={filters.priority} onChange={updateFilter('priority')} aria-label="Filter by priority">
              <option value="">Any priority</option>
              {PRIORITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} priority
                </option>
              ))}
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select value={filters.ordering} onChange={updateFilter('ordering')} aria-label="Sort order">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="priority">Priority first</option>
            </Select>
          </div>

          {(role === 'ADMIN' || role === 'AUTHORITY') && (
            <>
              {role === 'ADMIN' && (
                <div className="lg:col-span-4">
                  <Select
                    value={filters.department}
                    onChange={updateFilter('department')}
                    aria-label="Filter by department"
                  >
                    <option value="">All departments</option>
                    <option value="unassigned">Unassigned</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div className="lg:col-span-4">
                <Select
                  value={filters.assigned_to}
                  onChange={updateFilter('assigned_to')}
                  aria-label="Filter by assignment"
                >
                  <option value="">Anyone / any assignment</option>
                  <option value="me">Assigned to me</option>
                  <option value="unassigned">Unassigned officer</option>
                </Select>
              </div>
            </>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            {loading ? (
              'Updating results…'
            ) : (
              <>
                <span>
                  <span className="font-semibold text-slate-700">{count}</span> complaint
                  {count === 1 ? '' : 's'} found
                </span>
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-brand-50 px-2 py-0.5 font-medium text-brand-700">
                    {activeFilterCount} active filter{activeFilterCount === 1 ? '' : 's'}
                  </span>
                )}
              </>
            )}
          </p>
          {activeFilterCount > 0 && (
            <Button variant="ghost" size="sm" icon={X} onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {/* Results */}
      <div className="card-surface overflow-hidden">
        {loading && complaints.length === 0 && <LoadingState label="Loading complaints…" className="py-16" />}

        {!loading && error && (
          <ErrorState message={error} onRetry={loadComplaints} className="m-5 border-0" />
        )}

        {!loading && !error && complaints.length === 0 && (
          <EmptyState
            icon={ClipboardList}
            title={activeFilterCount > 0 ? 'No complaints match your filters' : 'No complaints yet'}
            description={
              activeFilterCount > 0
                ? 'Try widening your search or clearing one or more filters.'
                : role === 'CITIZEN'
                  ? 'When you report a civic issue, it will appear here with its full timeline.'
                  : 'New complaints assigned to your scope will appear here.'
            }
            action={
              activeFilterCount > 0 ? (
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : role !== 'AUTHORITY' ? (
                <Link to="/app/complaints/new" className={buttonStyles({ variant: 'primary', size: 'sm' })}>
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Report an issue
                </Link>
              ) : null
            }
            className="m-5 border-0 bg-transparent"
          />
        )}

        {complaints.length > 0 && (
          <>
            {error && (
              <p className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">
                {error}
              </p>
            )}
            <ul className={`divide-y divide-slate-100 transition-opacity ${loading ? 'opacity-60' : ''}`}>
              {complaints.map((item) => (
                <li key={item.id}>
                  <Link
                    to={`/app/complaints/${item.complaint_id}`}
                    className="group flex flex-col gap-4 px-4 py-4 transition hover:bg-slate-50/80 sm:px-5 lg:flex-row lg:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      {item.photo ? (
                        <img
                          src={item.photo}
                          alt=""
                          loading="lazy"
                          className="h-16 w-16 shrink-0 rounded-xl object-cover ring-1 ring-slate-200 sm:h-14 sm:w-14"
                        />
                      ) : (
                        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 ring-1 ring-slate-200/60 sm:h-14 sm:w-14">
                          <MapPin className="h-5 w-5" aria-hidden="true" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-slate-500">
                            {item.complaint_id}
                          </span>
                          <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:inline-flex">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: item.category?.color || '#94a3b8' }}
                              aria-hidden="true"
                            />
                            {item.category?.name || 'Uncategorised'}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm font-semibold text-slate-900 group-hover:text-brand-800">
                          {truncate(item.title, 96)}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          {item.area && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" aria-hidden="true" />
                              {item.area}
                            </span>
                          )}
                          {item.department ? (
                            <span className="truncate">{item.department.name}</span>
                          ) : (
                            <span className="text-amber-700">Awaiting department assignment</span>
                          )}
                          {item.assigned_officer && (
                            <span className="hidden truncate xl:inline">
                              Officer: {item.assigned_officer.full_name || item.assigned_officer.email}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 pl-[4.75rem] sm:pl-[4.375rem] lg:w-[300px] lg:justify-end lg:pl-0 xl:w-[340px]">
                      <StatusBadge status={item.status} />
                      <PriorityBadge priority={item.priority} />
                      <span
                        className="text-xs text-slate-500 lg:ml-auto lg:w-24 lg:text-right"
                        title={`Reported ${formatDate(item.created_at)}`}
                      >
                        {timeAgo(item.created_at)}
                      </span>
                      <ArrowRight
                        className="hidden h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600 lg:block"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              count={count}
              onPageChange={(nextPage) => {
                setPage(nextPage);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </>
        )}
      </div>

      {/* Status legend for quick orientation */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs text-slate-500">
        <span className="font-semibold text-slate-600">Status guide:</span>
        {STATUS_ORDER.map((status) => (
          <Link
            key={status}
            to={`/how-it-works`}
            className="inline-flex items-center gap-1.5 transition hover:text-slate-800"
          >
            <StatusBadge status={status} />
          </Link>
        ))}
      </div>
    </div>
  );
}
