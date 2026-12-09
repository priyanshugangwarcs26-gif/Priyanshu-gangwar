import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Lock,
  MapPin,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { cancelRegistration, getEvent, register } from '../api';
import type { EventView, RegistrationDetails, User } from '../types';
import { formatEventDate, formatShortTime } from '../utils/date';
import { EventStatusBadge } from '../components/StatusLabel';
import { EventImage } from '../components/EventImage';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { RegistrationModal } from '../components/RegistrationModal';
import { Link } from '../components/Router';
import { useToast } from '../components/Toast';

interface EventDetailsPageProps {
  eventId: string;
  user: User;
}

export function EventDetailsPage({ eventId, user }: EventDetailsPageProps) {
  const { showToast } = useToast();

  const [event, setEvent] = useState<EventView | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [regModalOpen, setRegModalOpen] = useState(false);

  const loadEvent = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getEvent(eventId);
      setEvent(data);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent, user.id]);

  const handleRegister = async (details: RegistrationDetails) => {
    if (!event) return;
    setActionBusy(true);
    try {
      const res = await register(event.id, details);
      setEvent(res.event);
      setRegModalOpen(false);

      if (res.status === 'registered') {
        showToast({
          variant: 'success',
          title: res.gotLastSeat ? 'You got the last seat!' : 'Registration confirmed',
          description: res.gotLastSeat
            ? `Final seat reserved for ${res.event.title}.`
            : `Your seat is confirmed for ${res.event.title}.`,
        });
      } else {
        showToast({
          variant: 'info',
          title: `Added to waitlist (#${res.waitlistPosition ?? 1})`,
          description: 'You will be automatically promoted if a registered seat opens.',
        });
      }
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Unable to complete registration',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!event) return;
    setActionBusy(true);
    try {
      const wasWaitlisted = event.user_registration?.status === 'waitlisted';
      const res = await cancelRegistration(event.id);
      setEvent(res.event);
      setConfirmOpen(false);
      showToast({
        variant: 'info',
        title: wasWaitlisted ? 'Removed from waitlist' : 'Registration cancelled',
        description: res.promotedUserName
          ? `Your seat was released and ${res.promotedUserName} was promoted from the waitlist.`
          : 'Your registration status has been updated.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Cancellation failed',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
        <div className="mt-6 animate-pulse rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="h-7 w-3/4 rounded bg-slate-200" />
          <div className="mt-4 h-4 w-1/3 rounded bg-slate-100" />
          <div className="mt-6 h-20 w-full rounded bg-slate-100" />
          <div className="mt-6 h-11 w-44 rounded-lg bg-slate-200" />
        </div>
      </main>
    );
  }

  if (!event) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <h1 className="font-display text-xl font-bold text-slate-900">Event not found</h1>
          <p className="mt-2 text-sm text-slate-600">
            This campus event may have been removed or the link is incorrect.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Events
          </Link>
        </div>
      </main>
    );
  }

  const regStatus = event.user_registration?.status;
  const isRegistered = regStatus === 'registered';
  const isWaitlisted = regStatus === 'waitlisted';
  const isUniversityEligible =
    event.university_id === user.university_id || event.open_to_all;
  const fillPercent =
    event.capacity > 0
      ? Math.min(100, Math.round((event.registered_count / event.capacity) * 100))
      : 0;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Events
        </Link>

        {user.role === 'organizer' && event.university_id === user.university_id && (
          <Link
            to="/organizer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-800"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Manage in Organizer Console
          </Link>
        )}
      </div>

      <article className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="aspect-video max-h-[320px] w-full overflow-hidden bg-slate-100">
          <EventImage
            title={event.title}
            imageUrl={event.image_url}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="p-6 sm:p-8">
          {/* Title & badges */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {event.university_name}
            </span>
            {event.open_to_all ? (
              <span className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Open to all universities
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {event.university_name} students only
              </span>
            )}
          </div>
          <EventStatusBadge event={event} />
        </div>

        <h1 className="mt-4 font-display text-2xl font-bold leading-tight text-slate-900 [text-wrap:balance] sm:text-3xl">
          {event.title}
        </h1>

        {/* Key Metadata Grid */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-y border-slate-100 py-5 sm:grid-cols-3">
          <div className="flex items-start gap-2.5">
            <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-slate-500">Date &amp; time</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                {formatEventDate(event.start_at)}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-slate-500">Venue</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">{event.venue}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <UserIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-slate-500">Organizer</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {event.organizer_name}
              </p>
            </div>
          </div>
        </div>

        {/* Event Description */}
        {event.description && (
          <div className="mt-6">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              About this event
            </h2>
            <p className="mt-2 max-w-prose text-sm leading-relaxed text-slate-700">
              {event.description}
            </p>
          </div>
        )}

        {/* Capacity Progress Bar */}
        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-slate-900 tabular-nums">
              {event.seats_remaining} of {event.capacity} seats remaining
            </span>
            <span className="text-xs text-slate-600 tabular-nums">
              {event.registered_count} registered
              {event.waitlisted_count > 0 ? ` · ${event.waitlisted_count} on waitlist` : ''}
            </span>
          </div>
          <div
            className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuenow={event.registered_count}
            aria-valuemin={0}
            aria-valuemax={event.capacity}
            aria-label="Event seat capacity"
          >
            <div
              className={`h-full transition-all duration-200 ${
                event.seats_remaining === 0
                  ? 'bg-rose-600'
                  : event.seats_remaining <= 3
                    ? 'bg-amber-500'
                    : 'bg-indigo-700'
              }`}
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        </div>

        {/* Current User Status Banner */}
        {(isRegistered || isWaitlisted) && (
          <div
            role="status"
            className={`mt-5 flex items-start gap-3 rounded-lg border p-4 ${
              isRegistered
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            {isRegistered ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
            ) : (
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            )}
            <div className="text-sm">
              {isRegistered ? (
                <>
                  <p className="font-semibold">You are registered for this event.</p>
                  {event.user_registration?.details && (
                    <p className="mt-1 text-xs text-emerald-800">
                      {event.user_registration.details.name} ·{' '}
                      <span className="font-mono">{event.user_registration.details.roll_no}</span> ·{' '}
                      {event.user_registration.details.course} ({event.user_registration.details.branch})
                    </p>
                  )}
                  {event.user_registration?.checked_in_at && (
                    <p className="mt-0.5 text-xs text-emerald-800 tabular-nums">
                      Checked in at {formatShortTime(event.user_registration.checked_in_at)}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="font-semibold">
                    You are #{event.user_waitlist_position} on the waitlist.
                  </p>
                  {event.user_registration?.details && (
                    <p className="mt-1 text-xs text-amber-800">
                      {event.user_registration.details.name} ·{' '}
                      <span className="font-mono">{event.user_registration.details.roll_no}</span> ·{' '}
                      {event.user_registration.details.course} ({event.user_registration.details.branch})
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Primary Action Area */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {event.is_past ? (
            <button
              type="button"
              disabled
              className="inline-flex min-h-[44px] cursor-not-allowed items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-500"
            >
              Event Ended
            </button>
          ) : isRegistered ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-rose-300 bg-white px-5 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
            >
              Cancel Registration
            </button>
          ) : isWaitlisted ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-rose-300 bg-white px-5 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
            >
              Leave Waitlist
            </button>
          ) : !isUniversityEligible ? (
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                disabled
                className="inline-flex min-h-[44px] cursor-not-allowed items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-500"
              >
                Only for {event.university_name} students.
              </button>
            </div>
          ) : event.seats_remaining > 0 ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => setRegModalOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-indigo-700 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-800 disabled:opacity-50"
            >
              Register
            </button>
          ) : (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => setRegModalOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-amber-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-50"
            >
              Join Waitlist
            </button>
          )}
        </div>
        </div>
      </article>

      <RegistrationModal
        open={regModalOpen}
        event={event}
        user={user}
        busy={actionBusy}
        onSubmit={handleRegister}
        onCancel={() => setRegModalOpen(false)}
      />

      <ConfirmDialog
        open={confirmOpen}
        title={isWaitlisted ? 'Leave waitlist?' : 'Cancel your registration?'}
        message={
          isWaitlisted
            ? `You will give up position #${event.user_waitlist_position} on the waitlist for "${event.title}".`
            : event.waitlisted_count > 0
              ? `Cancelling your seat for "${event.title}" will automatically promote the first student on the waitlist.`
              : `Are you sure you want to cancel your registration for "${event.title}"?`
        }
        confirmLabel={isWaitlisted ? 'Leave Waitlist' : 'Cancel Registration'}
        cancelLabel={isWaitlisted ? 'Stay on waitlist' : 'Keep seat'}
        busy={actionBusy}
        onConfirm={handleConfirmCancel}
        onCancel={() => setConfirmOpen(false)}
      />
    </main>
  );
}
