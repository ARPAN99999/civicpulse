import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowRightCircle,
  BadgeCheck,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  FilePlus2,
  FileText,
  History,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  UserRound,
  XCircle,
} from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../lib/api.js';
import { STATUS_META, nextStatusOptions } from '../../lib/constants.js';
import { formatDateTime, timeAgo } from '../../lib/format.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import Button, { buttonStyles } from '../../components/ui/Button.jsx';
import Card, { CardHeader } from '../../components/ui/Card.jsx';
import { PriorityBadge, StatusBadge } from '../../components/ui/Badge.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { Textarea } from '../../components/ui/Form.jsx';
import ComplaintMap from '../../components/map/ComplaintMap.jsx';
import AssignModal from '../../components/complaints/AssignModal.jsx';
import StatusUpdateModal from '../../components/complaints/StatusUpdateModal.jsx';
import EditComplaintModal from '../../components/complaints/EditComplaintModal.jsx';

function TimelineEntry({ entry, isLast }) {
  const event = entry.event;
  const statusMeta = entry.to_status ? STATUS_META[entry.to_status] : null;

  let Icon = FilePlus2;
  let iconClass = 'bg-brand-50 text-brand-700';
  let title = entry.event_display || 'Update';
  if (event === 'CREATED') {
    Icon = FilePlus2;
    title = 'Complaint submitted';
  } else if (event === 'ASSIGNED') {
    Icon = UserCheck;
    iconClass = 'bg-violet-50 text-violet-700';
    title = 'Assignment updated';
  } else if (event === 'STATUS_CHANGED') {
    title = `Status changed to ${entry.to_status_display || entry.to_status}`;
    iconClass = statusMeta?.soft || 'bg-slate-100 text-slate-600';
    if (entry.to_status === 'RESOLVED') Icon = CheckCircle2;
    else if (entry.to_status === 'VERIFIED') Icon = BadgeCheck;
    else if (entry.to_status === 'REOPENED') Icon = RotateCcw;
    else if (entry.to_status === 'REJECTED') Icon = XCircle;
    else Icon = ArrowRightCircle;
  }

  const actorName = entry.actor?.full_name || entry.actor?.email;
  const actorRole = entry.actor?.role_display;

  return (
    <li className="relative flex gap-3.5 pb-6 last:pb-0">
      {!isLast && (
        <span
          className="absolute left-4 top-9 h-[calc(100%-2rem)] w-px -translate-x-1/2 bg-slate-200"
          aria-hidden="true"
        />
      )}
      <span
        className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${iconClass}`}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <time
            className="shrink-0 text-xs text-slate-400"
            dateTime={entry.created_at}
            title={formatDateTime(entry.created_at)}
          >
            {timeAgo(entry.created_at)}
          </time>
        </div>
        {entry.from_status && entry.to_status && entry.from_status !== entry.to_status && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={entry.from_status} />
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <StatusBadge status={entry.to_status} />
          </div>
        )}
        {entry.note && (
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{entry.note}</p>
        )}
        <p className="mt-2 text-xs text-slate-400">
          {actorName ? (
            <>
              <span className="font-medium text-slate-500">{actorName}</span>
              {actorRole ? ` · ${actorRole}` : ''} ·{' '}
            </>
          ) : (
            'System · '
          )}
          {formatDateTime(entry.created_at)}
        </p>
      </div>
    </li>
  );
}

function InfoRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-xs font-medium text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right text-sm text-slate-800">{children}</dd>
    </div>
  );
}

function nextStepMessage(complaint, role) {
  switch (complaint.status) {
    case 'SUBMITTED':
      return role === 'CITIZEN'
        ? 'Your complaint has been received and is waiting for administrative review. You’ll be notified as soon as it is assigned to a department.'
        : 'This complaint is waiting for triage. An administrator needs to assign it to the responsible department.';
    case 'UNDER_REVIEW':
      return role === 'CITIZEN'
        ? 'The responsible department is reviewing your complaint. Work will begin once it moves to In progress.'
        : 'Review the issue and move it to In progress when work begins, or reject it with a clear reason if it cannot be handled.';
    case 'IN_PROGRESS':
      return role === 'CITIZEN'
        ? 'The team is working on your issue. You’ll be notified when it is marked Resolved.'
        : 'Once the work is finished, mark the complaint Resolved with a summary and, if possible, a photo as proof.';
    case 'RESOLVED':
      return role === 'CITIZEN'
        ? 'The authority marked this resolved. Check the site and verify the fix — or reopen the complaint if the problem is not actually solved.'
        : 'The authority has marked this resolved. It is now waiting for the citizen to verify the fix or reopen the complaint.';
    case 'VERIFIED':
      return 'The citizen confirmed the fix. This complaint is closed — thank you for helping improve the city.';
    case 'REOPENED':
      return role === 'CITIZEN'
        ? 'Your complaint has been reopened and sent back to the department. You’ll be notified as they respond.'
        : 'The citizen reported that the resolution did not hold. Please revisit the issue and update the status.';
    case 'REJECTED':
      return 'This complaint was rejected and is now closed. The rejection reason is shown above.';
    default:
      return '';
  }
}

export default function ComplaintDetailPage() {
  const { complaintId } = useParams();
  const { role } = useAuth();
  const { toast } = useToast();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [verifySubmitting, setVerifySubmitting] = useState(false);

  const loadComplaint = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/complaints/${complaintId}/`);
      setComplaint(response.data);
    } catch (err) {
      if (err.response?.status === 404) {
        setError('This complaint could not be found, or you do not have permission to view it.');
      } else {
        setError(getErrorMessage(err, 'Unable to load this complaint right now.'));
      }
      setComplaint(null);
    } finally {
      setLoading(false);
    }
  }, [complaintId]);

  useEffect(() => {
    loadComplaint();
  }, [loadComplaint]);

  const handleUpdated = (updated, message) => {
    setComplaint(updated);
    if (message) toast.success(message);
  };

  const openVerify = (action) => {
    setVerifyNote('');
    setVerifyError('');
    setModal(action);
  };

  const submitVerification = async (action) => {
    const note = verifyNote.trim();
    if (action === 'reopen' && !note) {
      setVerifyError('Please describe why the resolution is not acceptable.');
      return;
    }
    setVerifySubmitting(true);
    setVerifyError('');
    try {
      const response = await api.post(`/complaints/${complaintId}/verify/`, { action, note });
      setComplaint(response.data);
      setModal(null);
      setVerifyNote('');
      toast.success(
        action === 'verify'
          ? 'Thank you for verifying the resolution. The complaint is now closed.'
          : 'Complaint reopened. The department has been notified.',
      );
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setVerifyError(
        fieldErrors.note ||
          fieldErrors.action ||
          fieldErrors.status ||
          fieldErrors.detail ||
          getErrorMessage(err, 'Unable to submit your response right now.'),
      );
    } finally {
      setVerifySubmitting(false);
    }
  };

  if (loading && !complaint) {
    return (
      <div className="space-y-4">
        <Link to="/app/complaints" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to complaints
        </Link>
        <Card>
          <LoadingState label="Loading complaint…" className="py-20" />
        </Card>
      </div>
    );
  }

  if (error && !complaint) {
    return (
      <div className="space-y-4">
        <Link to="/app/complaints" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to complaints
        </Link>
        <ErrorState message={error} onRetry={loadComplaint} className="py-16" />
        <div className="text-center">
          <Link to="/app/complaints" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
            View complaints
          </Link>
        </div>
      </div>
    );
  }

  if (!complaint) return null;

  const nextStatuses = nextStatusOptions(complaint.status, role);
  const canUpdateStatus = Boolean(complaint.can_manage && nextStatuses.length > 0);
  const hasLatLng =
    Number.isFinite(Number(complaint.latitude)) && Number.isFinite(Number(complaint.longitude));
  const position = hasLatLng ? [Number(complaint.latitude), Number(complaint.longitude)] : null;
  const categoryMeta = complaint.category;
  const hasActions =
    complaint.can_edit || canUpdateStatus || complaint.can_assign || complaint.can_verify;
  const history = complaint.history || [];
  const isCitizenOwner = role === 'CITIZEN';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/app/complaints"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to complaints
        </Link>
        <Button variant="ghost" size="sm" icon={RefreshCw} onClick={loadComplaint} loading={loading}>
          Refresh
        </Button>
      </div>

      {/* Header */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
                {complaint.complaint_id}
              </span>
              <StatusBadge status={complaint.status} />
              <PriorityBadge priority={complaint.priority} />
            </div>
            <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl">
              {complaint.title}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: categoryMeta?.color || '#94a3b8' }}
                  aria-hidden="true"
                />
                {categoryMeta?.name || 'Uncategorised'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />
                {complaint.area ? `${complaint.area} · ` : ''}
                {complaint.address}
              </span>
              <span className="inline-flex items-center gap-1.5" title={formatDateTime(complaint.created_at)}>
                <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Reported {timeAgo(complaint.created_at)}
              </span>
            </div>
          </div>

          {hasActions && (
            <div className="flex shrink-0 flex-wrap items-center gap-2 lg:max-w-md lg:justify-end">
              {complaint.can_edit && (
                <Button variant="outline" icon={Pencil} onClick={() => setModal('edit')}>
                  Edit
                </Button>
              )}
              {complaint.can_assign && (
                <Button
                  variant={canUpdateStatus || complaint.can_verify ? 'outline' : 'primary'}
                  icon={UserCheck}
                  onClick={() => setModal('assign')}
                >
                  {complaint.department ? 'Reassign' : 'Assign'}
                </Button>
              )}
              {canUpdateStatus && (
                <Button
                  variant={complaint.can_verify ? 'outline' : 'primary'}
                  icon={RefreshCw}
                  onClick={() => setModal('status')}
                >
                  Update status
                </Button>
              )}
              {complaint.can_verify && (
                <>
                  <Button variant="civic" icon={BadgeCheck} onClick={() => openVerify('verify')}>
                    Verify resolution
                  </Button>
                  <Button variant="danger-outline" icon={RotateCcw} onClick={() => openVerify('reopen')}>
                    Reopen
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Status callouts */}
      {complaint.status === 'RESOLVED' && complaint.can_verify && (
        <div className="flex items-start gap-3 rounded-2xl border border-civic-200 bg-civic-50 px-4 py-3.5 text-sm text-civic-900 sm:px-5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-civic-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">Your verification is needed</p>
            <p className="mt-0.5 text-civic-800/90">
              The authority marked this complaint as resolved. Please check the location. If the issue
              is fixed, verify the resolution to close it. If not, reopen it and tell us what is still
              wrong.
            </p>
          </div>
        </div>
      )}
      {complaint.status === 'RESOLVED' && !complaint.can_verify && (
        <div className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 px-4 py-3.5 text-sm text-brand-900 sm:px-5">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">Awaiting citizen verification</p>
            <p className="mt-0.5 text-brand-800/90">
              The citizen has been notified to verify the resolution or reopen the complaint if the
              issue persists.
            </p>
          </div>
        </div>
      )}
      {complaint.status === 'REOPENED' && (
        <div className="flex items-start gap-3 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3.5 text-sm text-orange-900 sm:px-5">
          <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Reopened after resolution</p>
            <p className="mt-0.5 text-orange-800/90">
              {isCitizenOwner
                ? 'Your complaint has been sent back to the department for another look.'
                : 'The citizen reported that the issue is not fully resolved. Please review and take follow-up action.'}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_350px]">
        {/* Main column */}
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader title="Description" icon={FileText} />
            <div className="px-5 py-5">
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {complaint.description}
              </p>
            </div>
          </Card>

          {(complaint.resolution_note || complaint.resolution_photo) && (
            <Card className="border-civic-200">
              <CardHeader
                title="Resolution"
                subtitle={complaint.resolved_at ? `Marked resolved ${formatDateTime(complaint.resolved_at)}` : undefined}
                icon={CheckCircle2}
              />
              <div className="space-y-4 px-5 py-5">
                {complaint.resolution_note && (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                    {complaint.resolution_note}
                  </p>
                )}
                {complaint.resolution_photo && (
                  <a
                    href={complaint.resolution_photo}
                    target="_blank"
                    rel="noreferrer"
                    className="group block overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <img
                      src={complaint.resolution_photo}
                      alt="Resolution evidence"
                      className="max-h-[420px] w-full object-contain"
                    />
                    <span className="flex items-center justify-end gap-1.5 border-t border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-brand-700">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Open resolution photo
                    </span>
                  </a>
                )}
                {complaint.citizen_verified_at && (
                  <p className="inline-flex items-center gap-1.5 rounded-lg bg-civic-50 px-3 py-1.5 text-xs font-semibold text-civic-800">
                    <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                    Verified by citizen on {formatDateTime(complaint.citizen_verified_at)}
                  </p>
                )}
              </div>
            </Card>
          )}

          {complaint.status === 'REJECTED' && complaint.rejection_reason && (
            <Card className="border-rose-200">
              <CardHeader title="Rejection reason" icon={AlertCircle} />
              <div className="px-5 py-5">
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {complaint.rejection_reason}
                </p>
              </div>
            </Card>
          )}

          {complaint.photo && (
            <Card>
              <CardHeader title="Reported photo" icon={Camera} />
              <div className="px-5 py-5">
                <a
                  href={complaint.photo}
                  target="_blank"
                  rel="noreferrer"
                  className="group block overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                >
                  <img
                    src={complaint.photo}
                    alt={`Photo attached to ${complaint.complaint_id}`}
                    className="max-h-[460px] w-full object-contain"
                  />
                  <span className="flex items-center justify-end gap-1.5 border-t border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-brand-700">
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Open full photo
                  </span>
                </a>
              </div>
            </Card>
          )}

          {position && (
            <Card>
              <CardHeader title="Location" icon={MapPin} />
              <div className="space-y-4 px-5 py-5">
                <div className="flex flex-col gap-1 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div>
                    <p className="font-medium text-slate-800">{complaint.address}</p>
                    {complaint.area && <p className="text-slate-500">Area: {complaint.area}</p>}
                    <p className="mt-1 font-mono text-xs text-slate-400">
                      {Number(complaint.latitude).toFixed(5)}, {Number(complaint.longitude).toFixed(5)}
                    </p>
                  </div>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${complaint.latitude}&mlon=${complaint.longitude}#map=17/${complaint.latitude}/${complaint.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-900"
                  >
                    Open in OpenStreetMap
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
                <ComplaintMap complaints={[complaint]} center={position} zoom={15} height={280} />
              </div>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Timeline & updates"
              subtitle={`${history.length} recorded event${history.length === 1 ? '' : 's'}`}
              icon={History}
            />
            <div className="px-5 py-5">
              {history.length === 0 ? (
                <p className="text-sm text-slate-500">No timeline entries have been recorded yet.</p>
              ) : (
                <ol>
                  {history.map((entry, index) => (
                    <TimelineEntry key={entry.id} entry={entry} isLast={index === history.length - 1} />
                  ))}
                </ol>
              )}
            </div>
          </Card>
        </div>

        {/* Sidebar */}
        <aside className="space-y-5">
          <Card>
            <CardHeader title="Complaint details" icon={Building2} />
            <dl className="divide-y divide-slate-100 px-5 py-2">
              <InfoRow label="Complaint ID">
                <span className="font-mono text-xs font-semibold text-slate-700">
                  {complaint.complaint_id}
                </span>
              </InfoRow>
              <InfoRow label="Category">{categoryMeta?.name || 'Uncategorised'}</InfoRow>
              <InfoRow label="Priority">
                <PriorityBadge priority={complaint.priority} />
              </InfoRow>
              <InfoRow label="Status">
                <StatusBadge status={complaint.status} />
              </InfoRow>
              {complaint.citizen && (
                <InfoRow label="Reported by">
                  <span className="flex items-start justify-end gap-2">
                    <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {complaint.citizen.full_name || 'Citizen'}
                      </span>
                      {complaint.citizen.email && (
                        <span className="block truncate text-xs text-slate-500">
                          {complaint.citizen.email}
                        </span>
                      )}
                      {complaint.citizen.phone && (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                          <Phone className="h-3 w-3" aria-hidden="true" />
                          {complaint.citizen.phone}
                        </span>
                      )}
                    </span>
                  </span>
                </InfoRow>
              )}
              <InfoRow label="Department">
                {complaint.department ? (
                  <span className="font-medium">{complaint.department.name}</span>
                ) : (
                  <span className="text-amber-700">Not assigned yet</span>
                )}
              </InfoRow>
              <InfoRow label="Assigned officer">
                {complaint.assigned_officer ? (
                  <span>
                    <span className="block font-medium">
                      {complaint.assigned_officer.full_name || 'Officer'}
                    </span>
                    {complaint.assigned_officer.email && (
                      <span className="block truncate text-xs text-slate-500">
                        {complaint.assigned_officer.email}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-slate-500">Unassigned</span>
                )}
              </InfoRow>
              <InfoRow label="Reported on">{formatDateTime(complaint.created_at)}</InfoRow>
              <InfoRow label="Last updated">{formatDateTime(complaint.updated_at)}</InfoRow>
              {complaint.resolved_at && (
                <InfoRow label="Resolved on">{formatDateTime(complaint.resolved_at)}</InfoRow>
              )}
              {complaint.citizen_verified_at && (
                <InfoRow label="Verified on">{formatDateTime(complaint.citizen_verified_at)}</InfoRow>
              )}
            </dl>
          </Card>

          <Card className="bg-gradient-to-br from-brand-50 to-white p-5">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-brand-700 shadow-sm ring-1 ring-brand-100">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-slate-900">What happens next?</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {nextStepMessage(complaint, role)}
            </p>
            <Link
              to="/how-it-works"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-900"
            >
              Read the complaint lifecycle
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Card>
        </aside>
      </div>

      {/* Modals */}
      {complaint.can_assign && (
        <AssignModal
          open={modal === 'assign'}
          onClose={() => setModal(null)}
          complaint={complaint}
          onUpdated={handleUpdated}
        />
      )}
      {canUpdateStatus && (
        <StatusUpdateModal
          open={modal === 'status'}
          onClose={() => setModal(null)}
          complaint={complaint}
          role={role}
          onUpdated={handleUpdated}
        />
      )}
      {complaint.can_edit && (
        <EditComplaintModal
          open={modal === 'edit'}
          onClose={() => setModal(null)}
          complaint={complaint}
          onUpdated={handleUpdated}
        />
      )}

      <Modal
        open={modal === 'verify' || modal === 'reopen'}
        onClose={() => setModal(null)}
        title={modal === 'verify' ? 'Verify resolution' : 'Reopen complaint'}
        description={
          modal === 'verify'
            ? 'Confirm that the issue has been fixed. This closes the complaint as Verified.'
            : 'Tell the department what is still wrong. The complaint will be sent back for follow-up.'
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)} disabled={verifySubmitting}>
              Cancel
            </Button>
            {modal === 'verify' ? (
              <Button
                variant="civic"
                icon={BadgeCheck}
                loading={verifySubmitting}
                onClick={() => submitVerification('verify')}
              >
                {verifySubmitting ? 'Verifying…' : 'Confirm fix & verify'}
              </Button>
            ) : (
              <Button
                variant="danger"
                icon={RotateCcw}
                loading={verifySubmitting}
                onClick={() => submitVerification('reopen')}
              >
                {verifySubmitting ? 'Reopening…' : 'Reopen complaint'}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          {verifyError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {verifyError}
            </div>
          )}
          {complaint.resolution_note && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Authority’s resolution summary
              </p>
              <p className="mt-1 whitespace-pre-line leading-relaxed text-slate-700">
                {complaint.resolution_note}
              </p>
            </div>
          )}
          <Textarea
            label={modal === 'verify' ? 'Note (optional)' : 'Why is the resolution not acceptable?'}
            rows={4}
            placeholder={
              modal === 'verify'
                ? 'e.g. The pothole has been filled and the road is smooth again. Thank you.'
                : 'e.g. The water is still leaking from the same pipe near the school gate.'
            }
            value={verifyNote}
            onChange={(event) => {
              setVerifyNote(event.target.value);
              setVerifyError('');
            }}
            required={modal === 'reopen'}
            maxLength={2000}
            hint={
              modal === 'reopen'
                ? 'Required. Be specific so the department knows what to check.'
                : 'Optional. Your note is added to the complaint timeline.'
            }
          />
        </div>
      </Modal>
    </div>
  );
}
