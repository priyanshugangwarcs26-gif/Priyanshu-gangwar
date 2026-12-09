import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, MapPin } from 'lucide-react';
import { cancelRegistration, getEvents } from '../api';
import type { EventView, User } from '../types';
import { formatEventDate, formatShortTime } from '../utils/date';
import { RegistrationStatusBadge } from '../components/StatusLabel';
import { EventImage } from '../components/EventImage';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Link } from '../components/Router';
import { useToast } from '../components/Toast';

interface MyRegistrationsPageProps {
  user: User;
}

type TabKey = 'upcoming' | 'waitlisted' | 'history';

export function MyRegistrationsPage({ user }: MyRegistrationsPageProps) {
  const { showToast } = useToast();

  const [events, setEvents] = useState<EventView[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('upcoming');

  const [pendingCancel, setPendingCancel] = useState<EventView | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const all = await getEvents();
      setEvents(all.filter((e) => e.user_registration !== null));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, user.id]);

  const upcomingEvents = useMemo(
    () =>
      events
        .filter((e) => !e.is_past && e.user_registration?.status === 'registered')
        .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()),
    [events]
  );

  const waitlistedEvents = useMemo(
    () =>
      events
        .filter((e) => !e.is_past && e.user_registration?.status === 'waitlisted')
        .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()),
    [events]
  );

  const historyEvents = useMemo(
    () =>
      events
        .filter((e) => e.is_past || e.user_registration?.status === 'cancelled')
        .sort((a, b) => new Date(b.start_at).getTime() - new Date(a.start_at).getTime()),
    [events]
  );

  const visibleRows =
    activeTab === 'upcoming'
      ? upcomingEvents
      : activeTab === 'waitlisted'
        ? waitlistedEvents
        : historyEvents;

  const handleConfirmCancel = async () => {
    if (!pendingCancel) return;
    setCancelling(true);
    try {
      const wasWaitlisted = pendingCancel.user_registration?.status === 'waitlisted';
      const res = await cancelRegistration(pendingCancel.id);
      setPendingCancel(null);
      await loadData();
      showToast({
        variant: 'info',
        title: wasWaitlisted ? 'Removed from waitlist' : 'Registration cancelled',
        description: res.promotedUserName
          ? `${res.promotedUserName} was automatically promoted from the waitlist.`
          : `Cancelled "${pendingCancel.title}".`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Unable to cancel',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setCancelling(false);
    }
  };

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: 'upcoming', label: 'Upcoming', count: upcomingEvents.length },
    { key: 'waitlisted', label: 'Waitlisted', count: waitlistedEvents.length },
    { key: 'history', label: 'Past / Cancelled', count: historyEvents.length },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          My Registrations
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Track your confirmed seats, waitlist queue positions, check-in status, and past events.
        </p>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Registration status tabs"
          className="mt-5 flex flex-wrap gap-2"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-indigo-700 bg-indigo-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono tabular-nums ${
                    active ? 'text-indigo-100' : 'text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="mt-6 space-y-3" aria-label="Loading registrations">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <Calendar className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            {activeTab === 'upcoming'
              ? 'No upcoming registrations'
              : activeTab === 'waitlisted'
                ? 'Not on any waitlists'
                : 'No past or cancelled registrations'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            {activeTab === 'upcoming'
              ? 'Explore upcoming events at your university or open inter-university sessions.'
              : activeTab === 'waitlisted'
                ? 'When an event reaches capacity, joining the waitlist reserves your place in queue.'
                : 'Completed and cancelled events will appear here for your records.'}
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex min-h-[40px] items-center justify-center rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
          >
            Browse campus events
          </Link>
        </div>
      ) : (
        <div className="mt-6 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {visibleRows.map((event) => {
            const reg = event.user_registration!;
            const canCancel =
              !event.is_past && (reg.status === 'registered' || reg.status === 'waitlisted');

            return (
              <div
                key={event.id}
                className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                  <Link
                    to={`/events/${event.id}`}
                    className="aspect-video w-full shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 sm:w-36"
                  >
                    <EventImage
                      title={event.title}
                      imageUrl={event.image_url}
                      className="h-full w-full object-cover"
                    />
                  </Link>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/events/${event.id}`}
                        className="font-display text-base font-semibold text-slate-900 hover:text-indigo-700"
                      >
                        {event.title}
                      </Link>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="font-medium text-slate-700">{event.university_name}</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {formatEventDate(event.start_at)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {event.venue}
                      </span>
                    </div>
                    {reg.details && (
                      <p className="mt-1.5 text-xs text-slate-500">
                        {reg.details.name} ·{' '}
                        <span className="font-mono">{reg.details.roll_no}</span> ·{' '}
                        {reg.details.course} ({reg.details.branch})
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:justify-end shrink-0">
                  <RegistrationStatusBadge
                    status={reg.status}
                    waitlistPosition={event.user_waitlist_position}
                  />

                  {reg.status === 'registered' && (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums ${
                        reg.checked_in_at ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {reg.checked_in_at ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Checked in {formatShortTime(reg.checked_in_at)}
                        </>
                      ) : (
                        <>
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          Not checked in
                        </>
                      )}
                    </span>
                  )}

                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => setPendingCancel(event)}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap"
                    >
                      {reg.status === 'waitlisted' ? 'Leave Waitlist' : 'Cancel'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={pendingCancel !== null}
        title={
          pendingCancel?.user_registration?.status === 'waitlisted'
            ? 'Leave waitlist?'
            : 'Cancel registration?'
        }
        message={
          pendingCancel
            ? pendingCancel.user_registration?.status === 'waitlisted'
              ? `You will leave the waitlist for "${pendingCancel.title}".`
              : `Cancel your seat for "${pendingCancel.title}"? If anyone is on the waitlist, the first student in queue will be promoted.`
            : ''
        }
        confirmLabel={
          pendingCancel?.user_registration?.status === 'waitlisted'
            ? 'Leave Waitlist'
            : 'Cancel Registration'
        }
        cancelLabel="Keep"
        busy={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setPendingCancel(null)}
      />
    </main>
  );
}
