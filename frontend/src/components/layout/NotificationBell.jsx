import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  CircleCheck,
  ClipboardCheck,
  Megaphone,
  UserPlus,
} from 'lucide-react';
import api from '../../lib/api.js';
import { timeAgo } from '../../lib/format.js';

const TYPE_ICONS = {
  status_update: Megaphone,
  assignment: UserPlus,
  resolution: CircleCheck,
  verification: ClipboardCheck,
  system: Bell,
};

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);
  const navigate = useNavigate();

  const loadUnread = useCallback(async () => {
    try {
      const response = await api.get('/notifications/unread-count/');
      setUnreadCount(response.data.unread_count || 0);
    } catch {
      // Do not interrupt the page if the badge poll fails.
    }
  }, []);

  const loadRecent = useCallback(async () => {
    setLoading(true);
    try {
      const [listResponse, countResponse] = await Promise.all([
        api.get('/notifications/?page_size=6'),
        api.get('/notifications/unread-count/'),
      ]);
      setNotifications(listResponse.data.results || []);
      setUnreadCount(countResponse.data.unread_count || 0);
    } catch {
      // Keep previous state; the full notifications page shows detailed errors.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUnread();
    const timer = setInterval(loadUnread, 30000);
    return () => clearInterval(timer);
  }, [loadUnread]);

  useEffect(() => {
    if (open) loadRecent();
  }, [open, loadRecent]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const openNotification = async (item) => {
    setOpen(false);
    if (!item.is_read) {
      try {
        await api.post(`/notifications/${item.id}/read/`);
        setNotifications((current) =>
          current.map((entry) => (entry.id === item.id ? { ...entry, is_read: true } : entry)),
        );
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        // Navigation still proceeds.
      }
    }
    if (item.complaint?.complaint_id) {
      navigate(`/app/complaints/${item.complaint.complaint_id}`);
    } else {
      navigate('/app/notifications');
    }
  };

  const markAllRead = async () => {
    try {
      await api.post('/notifications/read-all/');
      setNotifications((current) => current.map((entry) => ({ ...entry, is_read: true })));
      setUnreadCount(0);
    } catch {
      // Ignore; user can retry.
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
        aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[calc(100vw-2rem)] max-w-sm animate-fade-in overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card-hover">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">Notifications</p>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unreadCount === 0}
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 transition hover:text-brand-900 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {loading && notifications.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-slate-500">Loading…</p>
            )}
            {!loading && notifications.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-slate-500">
                You have no notifications yet.
              </p>
            )}
            {notifications.map((item) => {
              const Icon = TYPE_ICONS[item.notification_type] || Bell;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openNotification(item)}
                  className={`flex w-full items-start gap-3 border-b border-slate-50 px-4 py-3 text-left transition last:border-b-0 hover:bg-slate-50 ${
                    item.is_read ? '' : 'bg-brand-50/40'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      item.is_read ? 'bg-slate-100 text-slate-500' : 'bg-brand-100 text-brand-700'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span
                        className={`text-sm ${
                          item.is_read ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'
                        }`}
                      >
                        {item.title}
                      </span>
                      {!item.is_read && (
                        <span
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600"
                          aria-label="Unread"
                        />
                      )}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-slate-500">
                      {item.message}
                    </span>
                    <span className="mt-1 block text-[11px] text-slate-400">
                      {timeAgo(item.created_at)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              navigate('/app/notifications');
            }}
            className="block w-full border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-center text-sm font-semibold text-brand-700 transition hover:bg-slate-100"
          >
            View all notifications
          </button>
        </div>
      )}
    </div>
  );
}
