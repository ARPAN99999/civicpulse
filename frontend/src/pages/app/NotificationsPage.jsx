import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  CircleCheck,
  ClipboardCheck,
  MailOpen,
  Megaphone,
  UserPlus,
} from 'lucide-react';
import api, { getErrorMessage, toQuery } from '../../lib/api.js';
import { formatDateTime, timeAgo } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import Pagination from '../../components/ui/Pagination.jsx';

const PAGE_SIZE = 20;

const TYPE_META = {
  status_update: { icon: Megaphone, className: 'bg-brand-50 text-brand-700' },
  assignment: { icon: UserPlus, className: 'bg-violet-50 text-violet-700' },
  resolution: { icon: CircleCheck, className: 'bg-civic-50 text-civic-700' },
  verification: { icon: ClipboardCheck, className: 'bg-amber-50 text-amber-700' },
  system: { icon: Bell, className: 'bg-slate-100 text-slate-600' },
};

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [tab, setTab] = useState('all');
  const [page, setPage] = useState(1);
  const [notifications, setNotifications] = useState([]);
  const [count, setCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [markingAll, setMarkingAll] = useState(false);

  const loadUnreadCount = useCallback(async () => {
    try {
      const response = await api.get('/notifications/unread-count/');
      setUnreadCount(response.data.unread_count || 0);
    } catch {
      // Badge stays at last known value.
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(
        `/notifications/${toQuery({
          page,
          is_read: tab === 'unread' ? 'false' : undefined,
        })}`,
      );
      setNotifications(response.data.results || []);
      setCount(response.data.count || 0);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load notifications right now.'));
      setNotifications([]);
      setCount(0);
    } finally {
      setLoading(false);
    }
  }, [page, tab]);

  useEffect(() => {
    loadNotifications();
    loadUnreadCount();
  }, [loadNotifications, loadUnreadCount]);

  const changeTab = (nextTab) => {
    setTab(nextTab);
    setPage(1);
  };

  const markRead = async (item) => {
    if (item.is_read) return item;
    try {
      const response = await api.post(`/notifications/${item.id}/read/`);
      setNotifications((current) => {
        if (tab === 'unread') {
          return current.filter((entry) => entry.id !== item.id);
        }
        return current.map((entry) => (entry.id === item.id ? response.data : entry));
      });
      if (tab === 'unread') {
        setCount((value) => Math.max(0, value - 1));
      }
      setUnreadCount((value) => Math.max(0, value - 1));
      return response.data;
    } catch {
      return item;
    }
  };

  const openNotification = async (item) => {
    if (!item.is_read) await markRead(item);
    if (item.complaint?.complaint_id) {
      navigate(`/app/complaints/${item.complaint.complaint_id}`);
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      const response = await api.post('/notifications/read-all/');
      setUnreadCount(0);
      toast.success(
        response.data.updated
          ? `${response.data.updated} notification${response.data.updated === 1 ? '' : 's'} marked as read.`
          : 'You’re all caught up.',
      );
      if (tab === 'unread') {
        setPage(1);
        loadNotifications();
      } else {
        setNotifications((current) => current.map((entry) => ({ ...entry, is_read: true })));
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to mark notifications as read right now.'));
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Notifications</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Status changes, assignment updates and resolution alerts for your complaints.
          </p>
        </div>
        <Button
          variant="outline"
          icon={CheckCheck}
          onClick={markAllRead}
          loading={markingAll}
          disabled={unreadCount === 0}
        >
          Mark all as read
        </Button>
      </div>

      <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-card sm:w-fit">
        {[
          { key: 'all', label: 'All notifications' },
          { key: 'unread', label: `Unread${unreadCount ? ` (${unreadCount})` : ''}` },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => changeTab(item.key)}
            className={`flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition sm:flex-none ${
              tab === item.key
                ? 'bg-brand-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="card-surface overflow-hidden">
        {loading && notifications.length === 0 && <LoadingState label="Loading notifications…" className="py-16" />}
        {!loading && error && <ErrorState message={error} onRetry={loadNotifications} className="m-5 border-0" />}
        {!loading && !error && notifications.length === 0 && (
          <EmptyState
            icon={tab === 'unread' ? MailOpen : Bell}
            title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            description={
              tab === 'unread'
                ? 'You’re all caught up. New updates about your complaints will appear here.'
                : 'When a complaint is assigned, updated or resolved, you’ll be notified here.'
            }
            action={
              tab === 'unread' ? (
                <Button variant="outline" size="sm" onClick={() => changeTab('all')}>
                  View all notifications
                </Button>
              ) : null
            }
            className="m-5 border-0 bg-transparent"
          />
        )}

        {notifications.length > 0 && (
          <>
            <ul className={`divide-y divide-slate-100 ${loading ? 'opacity-60' : ''}`}>
              {notifications.map((item) => {
                const meta = TYPE_META[item.notification_type] || TYPE_META.system;
                const Icon = meta.icon;
                return (
                  <li key={item.id}>
                    <div
                      role={item.complaint?.complaint_id ? 'button' : undefined}
                      tabIndex={item.complaint?.complaint_id ? 0 : undefined}
                      onClick={() => item.complaint?.complaint_id && openNotification(item)}
                      onKeyDown={(event) => {
                        if (
                          item.complaint?.complaint_id &&
                          (event.key === 'Enter' || event.key === ' ')
                        ) {
                          event.preventDefault();
                          openNotification(item);
                        }
                      }}
                      className={`flex items-start gap-3.5 px-4 py-4 transition sm:px-5 ${
                        item.is_read ? 'bg-white' : 'bg-brand-50/40'
                      } ${item.complaint?.complaint_id ? 'cursor-pointer hover:bg-slate-50' : ''}`}
                    >
                      <span
                        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.className}`}
                      >
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                          <p
                            className={`text-sm ${
                              item.is_read ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'
                            }`}
                          >
                            {item.title}
                          </p>
                          <span
                            className="shrink-0 text-xs text-slate-400"
                            title={formatDateTime(item.created_at)}
                          >
                            {timeAgo(item.created_at)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.message}</p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-3">
                          {item.complaint?.complaint_id && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                              {item.complaint.complaint_id}
                            </span>
                          )}
                          {item.complaint?.complaint_id && (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                openNotification(item);
                              }}
                              className="text-xs font-semibold text-brand-700 hover:text-brand-900"
                            >
                              View complaint →
                            </button>
                          )}
                          {!item.is_read && (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                markRead(item);
                              }}
                              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                            >
                              Mark as read
                            </button>
                          )}
                        </div>
                      </div>
                      {!item.is_read && (
                        <span
                          className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-600"
                          aria-label="Unread"
                        />
                      )}
                    </div>
                  </li>
                );
              })}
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
    </div>
  );
}
