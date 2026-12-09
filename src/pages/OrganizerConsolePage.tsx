import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Edit3,
  Globe,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  checkIn,
  createEvent,
  generateDescriptionWithSource,
  getEventAttendees,
  getEvents,
  undoCheckIn,
  updateEvent,
} from '../api';
import type { AttendeeDetail, EventView, User } from '../types';
import {
  formatDateTimeInputValue,
  formatEventDate,
  formatShortTime,
  isPastDate,
} from '../utils/date';
import { EventStatusBadge } from '../components/StatusLabel';
import { EventImage } from '../components/EventImage';
import { EVENT_COVER_OPTIONS } from '../utils/eventImages';
import { Link } from '../components/Router';
import { useToast } from '../components/Toast';

interface OrganizerConsolePageProps {
  user: User;
}

interface EventFormErrors {
  title?: string;
  venue?: string;
  start_at?: string;
  capacity?: string;
}

export function OrganizerConsolePage({ user }: OrganizerConsolePageProps) {
  const { showToast } = useToast();

  const [events, setEvents] = useState<EventView[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const [attendees, setAttendees] = useState<{
    registered: AttendeeDetail[];
    waitlisted: AttendeeDetail[];
  }>({ registered: [], waitlisted: [] });
  const [attendeesLoading, setAttendeesLoading] = useState(false);
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [checkInBusyUserId, setCheckInBusyUserId] = useState<string | null>(null);

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventView | null>(null);
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [startAt, setStartAt] = useState('');
  const [capacity, setCapacity] = useState('30');
  const [openToAll, setOpenToAll] = useState(false);
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState(EVENT_COVER_OPTIONS[0].url);
  const [formErrors, setFormErrors] = useState<EventFormErrors>({});
  const [formBusy, setFormBusy] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftSource, setDraftSource] = useState<'gemini' | 'mock'>('mock');

  // Per-event check-in count map for overall check-in rate stat
  const [allCheckInStats, setAllCheckInStats] = useState<{
    totalRegistered: number;
    totalCheckedIn: number;
  }>({ totalRegistered: 0, totalCheckedIn: 0 });

  const isOrganizer = user.role === 'organizer';

  const loadOrganizerEvents = useCallback(
    async (preferredEventId?: string) => {
      if (!isOrganizer) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const all = await getEvents();
        const uniEvents = all
          .filter((e) => e.university_id === user.university_id)
          .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime());

        setEvents(uniEvents);

        // Compute aggregate check-in stats across organizer's events
        const attendeeResults = await Promise.all(uniEvents.map((e) => getEventAttendees(e.id)));
        let totalReg = 0;
        let totalChecked = 0;
        for (const res of attendeeResults) {
          totalReg += res.registered.length;
          totalChecked += res.registered.filter((r) => r.registration.checked_in_at !== null).length;
        }
        setAllCheckInStats({ totalRegistered: totalReg, totalCheckedIn: totalChecked });

        const targetId =
          preferredEventId && uniEvents.some((e) => e.id === preferredEventId)
            ? preferredEventId
            : selectedEventId && uniEvents.some((e) => e.id === selectedEventId)
              ? selectedEventId
              : uniEvents[0]?.id ?? null;
        setSelectedEventId(targetId);
      } finally {
        setLoading(false);
      }
    },
    [isOrganizer, user.university_id, selectedEventId]
  );

  useEffect(() => {
    loadOrganizerEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, user.university_id, user.role]);

  const loadSelectedAttendees = useCallback(async () => {
    if (!selectedEventId || !isOrganizer) {
      setAttendees({ registered: [], waitlisted: [] });
      return;
    }
    setAttendeesLoading(true);
    try {
      const res = await getEventAttendees(selectedEventId);
      setAttendees(res);
    } finally {
      setAttendeesLoading(false);
    }
  }, [selectedEventId, isOrganizer]);

  useEffect(() => {
    loadSelectedAttendees();
  }, [loadSelectedAttendees]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  );

  const filteredRegistered = useMemo(() => {
    const q = attendeeSearch.trim().toLowerCase();
    if (!q) return attendees.registered;
    return attendees.registered.filter(
      (a) =>
        a.user.name.toLowerCase().includes(q) || a.user.roll_no.toLowerCase().includes(q)
    );
  }, [attendees.registered, attendeeSearch]);

  const filteredWaitlisted = useMemo(() => {
    const q = attendeeSearch.trim().toLowerCase();
    if (!q) return attendees.waitlisted;
    return attendees.waitlisted.filter(
      (a) =>
        a.user.name.toLowerCase().includes(q) || a.user.roll_no.toLowerCase().includes(q)
    );
  }, [attendees.waitlisted, attendeeSearch]);

  const checkInRate =
    allCheckInStats.totalRegistered > 0
      ? Math.round((allCheckInStats.totalCheckedIn / allCheckInStats.totalRegistered) * 100)
      : 0;

  const openCreateForm = () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrow.setHours(16, 0, 0, 0);
    setEditingEvent(null);
    setTitle('');
    setVenue('');
    setStartAt(formatDateTimeInputValue(tomorrow.toISOString()));
    setCapacity('30');
    setOpenToAll(false);
    setDescription('');
    setImageUrl(EVENT_COVER_OPTIONS[0].url);
    setDraftSource('mock');
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditForm = (evt: EventView) => {
    setEditingEvent(evt);
    setTitle(evt.title);
    setVenue(evt.venue);
    setStartAt(formatDateTimeInputValue(evt.start_at));
    setCapacity(String(evt.capacity));
    setOpenToAll(evt.open_to_all);
    setDescription(evt.description ?? '');
    setImageUrl(evt.image_url ?? EVENT_COVER_OPTIONS[0].url);
    setDraftSource('mock');
    setFormErrors({});
    setFormOpen(true);
  };

  const validateEventForm = (): boolean => {
    const next: EventFormErrors = {};
    if (!title.trim()) next.title = 'Event title is required.';
    if (!venue.trim()) next.venue = 'Venue is required.';
    if (!startAt) {
      next.start_at = 'Date and time are required.';
    } else if (isPastDate(new Date(startAt).toISOString())) {
      next.start_at = 'Event date and time must be in the future.';
    }

    const parsedCap = Number(capacity);
    if (!capacity || !Number.isFinite(parsedCap) || parsedCap < 1) {
      next.capacity = 'Capacity must be at least 1.';
    } else if (editingEvent && parsedCap < editingEvent.registered_count) {
      next.capacity = `Capacity cannot be less than current registered count (${editingEvent.registered_count}).`;
    }

    setFormErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateEventForm()) return;

    setFormBusy(true);
    try {
      const payload = {
        title: title.trim(),
        venue: venue.trim(),
        start_at: new Date(startAt).toISOString(),
        capacity: Math.floor(Number(capacity)),
        open_to_all: openToAll,
        description: description.trim(),
        image_url: imageUrl,
      };

      if (editingEvent) {
        const updated = await updateEvent(editingEvent.id, payload);
        setFormOpen(false);
        await loadOrganizerEvents(updated.id);
        await loadSelectedAttendees();
        showToast({
          variant: 'success',
          title: 'Event updated',
          description: `"${updated.title}" has been saved.`,
        });
      } else {
        const created = await createEvent(payload);
        setFormOpen(false);
        await loadOrganizerEvents(created.id);
        showToast({
          variant: 'success',
          title: 'Event published',
          description: `"${created.title}" is now live.`,
        });
      }
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not save event',
        description: err instanceof Error ? err.message : 'Please check your input.',
      });
    } finally {
      setFormBusy(false);
    }
  };

  const handleDraftDescription = async () => {
    setDraftBusy(true);
    try {
      const res = await generateDescriptionWithSource(title, venue);
      setDescription(res.description);
      setDraftSource(res.source);
      showToast({
        variant: 'info',
        title: 'Draft description inserted',
        description:
          res.source === 'gemini'
            ? 'Drafted with Gemini AI.'
            : 'Generated with the local mock template.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not draft description',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setDraftBusy(false);
    }
  };

  const handleCheckIn = async (eventId: string, attendeeUserId: string, undo = false) => {
    setCheckInBusyUserId(attendeeUserId);
    try {
      if (undo) {
        await undoCheckIn(eventId, attendeeUserId);
        showToast({
          variant: 'info',
          title: 'Check-in undone',
        });
      } else {
        await checkIn(eventId, attendeeUserId);
        showToast({
          variant: 'success',
          title: 'Attendee checked in',
        });
      }
      await Promise.all([loadSelectedAttendees(), loadOrganizerEvents(eventId)]);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Check-in update failed',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setCheckInBusyUserId(null);
    }
  };

  if (!isOrganizer) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-slate-900">
            Organizer access only
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            You are signed in as a student (<span className="font-mono">{user.roll_no}</span>).
            Only club organizers can create events, inspect waitlists, and check attendees in.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex min-h-[40px] items-center justify-center rounded-lg bg-indigo-700 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
          >
            Back to Events
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Organizer Console
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Manage events, waitlists, and live check-ins for your university.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-800 whitespace-nowrap"
        >
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          Create Event
        </button>
      </div>

      {/* Summary Stats */}
      <section aria-label="Organizer summary metrics" className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total university events</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {events.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total registrations</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {allCheckInStats.totalRegistered}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Check-in rate</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {checkInRate}%
          </p>
        </div>
      </section>

      {/* Main Split: Events List + Attendee Management */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Organizer's University Events */}
        <section aria-label="Your university events" className="lg:col-span-5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            University Events ({events.length})
          </h2>

          {loading ? (
            <div className="mt-3 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
                />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-6 text-center">
              <p className="text-sm font-medium text-slate-900">No events yet</p>
              <p className="mt-1 text-xs text-slate-600">
                Create your university’s first campus event to start accepting registrations.
              </p>
              <button
                type="button"
                onClick={openCreateForm}
                className="mt-4 inline-flex min-h-[38px] items-center justify-center rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800"
              >
                Create Event
              </button>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {events.map((evt) => {
                const selected = evt.id === selectedEventId;
                return (
                  <div
                    key={evt.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50/35'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedEventId(evt.id)}
                        className="text-left focus:outline-none"
                      >
                        <h3 className="font-display text-sm font-semibold text-slate-900 line-clamp-2">
                          {evt.title}
                        </h3>
                      </button>
                      <EventStatusBadge event={evt} />
                    </div>

                    <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
                      {formatEventDate(evt.start_at)} · {evt.venue}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                      <div className="flex items-center gap-3 text-slate-700 tabular-nums">
                        <span>
                          <strong>{evt.registered_count}</strong>/{evt.capacity} registered
                        </span>
                        {evt.waitlisted_count > 0 && (
                          <span className="text-amber-800">
                            {evt.waitlisted_count} waitlisted
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditForm(evt)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedEventId(evt.id)}
                          className={`rounded px-2.5 py-1 text-xs font-semibold ${
                            selected
                              ? 'bg-indigo-700 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {selected ? 'Selected' : 'Attendees'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Per-Event Attendee & Waitlist Panel */}
        <section aria-label="Event attendee roster" className="lg:col-span-7">
          {selectedEvent ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="hidden aspect-video w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 sm:block">
                    <EventImage
                      title={selectedEvent.title}
                      imageUrl={selectedEvent.image_url}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {selectedEvent.title}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="tabular-nums">
                        {selectedEvent.registered_count} of {selectedEvent.capacity} seats filled
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {selectedEvent.waitlisted_count} waitlisted
                      </span>
                      {selectedEvent.open_to_all && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-indigo-700">
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            Open to all
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="w-full sm:w-56">
                  <label htmlFor="attendee-search" className="sr-only">
                    Search attendees by name or roll number
                  </label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="attendee-search"
                      type="search"
                      value={attendeeSearch}
                      onChange={(e) => setAttendeeSearch(e.target.value)}
                      placeholder="Search name or roll no…"
                      className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {attendeesLoading ? (
                <div className="mt-4 space-y-2.5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
                  ))}
                </div>
              ) : (
                <div className="mt-5 space-y-6">
                  {/* Registered List */}
                  <div>
                    <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Registered Attendees ({filteredRegistered.length})
                    </h3>

                    {filteredRegistered.length === 0 ? (
                      <p className="mt-2 rounded-lg border border-slate-100 bg-slate-50 px-4 py-4 text-xs text-slate-600">
                        {attendeeSearch.trim()
                          ? 'No registered attendees match that name or roll number.'
                          : 'No registered attendees yet.'}
                      </p>
                    ) : (
                      <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {filteredRegistered.map((item) => {
                          const checkedIn = item.registration.checked_in_at !== null;
                          const busy = checkInBusyUserId === item.user.id;
                          return (
                            <li
                              key={item.user.id}
                              className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900">
                                  {item.registration.details?.name ?? item.user.name}{' '}
                                  <span className="font-mono text-xs font-normal text-slate-500">
                                    · {item.registration.details?.roll_no ?? item.user.roll_no}
                                  </span>
                                </p>
                                <p className="mt-0.5 truncate text-xs text-slate-600">
                                  {item.user.email} · {item.university_name}
                                </p>
                                {item.registration.details && (
                                  <p className="mt-0.5 text-xs font-medium text-slate-700">
                                    {item.registration.details.course} · {item.registration.details.branch}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2.5 shrink-0">
                                {checkedIn ? (
                                  <>
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 tabular-nums">
                                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      {formatShortTime(item.registration.checked_in_at!)}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        handleCheckIn(selectedEvent.id, item.user.id, true)
                                      }
                                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                                    >
                                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                      Undo check-in
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      handleCheckIn(selectedEvent.id, item.user.id, false)
                                    }
                                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-indigo-700 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                    {busy ? 'Saving…' : 'Check in'}
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Ordered Waitlist */}
                  <div>
                    <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Ordered Waitlist ({filteredWaitlisted.length})
                    </h3>

                    {filteredWaitlisted.length === 0 ? (
                      <p className="mt-2 rounded-lg border border-slate-100 bg-slate-50 px-4 py-4 text-xs text-slate-600">
                        {attendeeSearch.trim()
                          ? 'No waitlisted students match that search.'
                          : 'Waitlist is currently empty.'}
                      </p>
                    ) : (
                      <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {filteredWaitlisted.map((item) => (
                          <li
                            key={item.user.id}
                            className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-amber-200 bg-amber-50 font-mono text-xs font-semibold text-amber-800 tabular-nums">
                                #{item.waitlist_position}
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900">
                                  {item.registration.details?.name ?? item.user.name}{' '}
                                  <span className="font-mono text-xs font-normal text-slate-500">
                                    · {item.registration.details?.roll_no ?? item.user.roll_no}
                                  </span>
                                </p>
                                <p className="mt-0.5 truncate text-xs text-slate-600">
                                  {item.user.email} · {item.university_name}
                                </p>
                                {item.registration.details && (
                                  <p className="mt-0.5 text-xs font-medium text-slate-700">
                                    {item.registration.details.course} · {item.registration.details.branch}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span className="text-xs font-medium text-amber-800 shrink-0">
                              Queued (auto-promotes on cancel)
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm text-slate-600">
                Select an event from the list to inspect attendees and check people in.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Create / Edit Event Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-form-title"
          onClick={() => {
            if (!formBusy) setFormOpen(false);
          }}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 id="event-form-title" className="font-display text-lg font-bold text-slate-900">
                {editingEvent ? 'Edit Event' : 'Create New Event'}
              </h2>
              <button
                type="button"
                disabled={formBusy}
                onClick={() => setFormOpen(false)}
                aria-label="Close event form"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} noValidate className="mt-5 space-y-4">
              <div>
                <label htmlFor="evt-title" className="block text-xs font-semibold text-slate-700">
                  Event Title
                </label>
                <input
                  id="evt-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (formErrors.title) setFormErrors((p) => ({ ...p, title: undefined }));
                  }}
                  placeholder="Distributed Systems Workshop"
                  className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none ${
                    formErrors.title ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {formErrors.title && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.title}</p>
                )}
              </div>

              <div>
                <label htmlFor="evt-venue" className="block text-xs font-semibold text-slate-700">
                  Venue
                </label>
                <input
                  id="evt-venue"
                  type="text"
                  value={venue}
                  onChange={(e) => {
                    setVenue(e.target.value);
                    if (formErrors.venue) setFormErrors((p) => ({ ...p, venue: undefined }));
                  }}
                  placeholder="Engineering Block B · Room 302"
                  className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none ${
                    formErrors.venue ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {formErrors.venue && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.venue}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="evt-datetime"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Date &amp; Time
                  </label>
                  <input
                    id="evt-datetime"
                    type="datetime-local"
                    value={startAt}
                    onChange={(e) => {
                      setStartAt(e.target.value);
                      if (formErrors.start_at)
                        setFormErrors((p) => ({ ...p, start_at: undefined }));
                    }}
                    className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none ${
                      formErrors.start_at ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {formErrors.start_at && (
                    <p className="mt-1 text-xs text-rose-600">{formErrors.start_at}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="evt-capacity"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Capacity
                  </label>
                  <input
                    id="evt-capacity"
                    type="number"
                    min={editingEvent ? Math.max(1, editingEvent.registered_count) : 1}
                    value={capacity}
                    onChange={(e) => {
                      setCapacity(e.target.value);
                      if (formErrors.capacity)
                        setFormErrors((p) => ({ ...p, capacity: undefined }));
                    }}
                    className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-indigo-600 focus:outline-none ${
                      formErrors.capacity ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  {formErrors.capacity ? (
                    <p className="mt-1 text-xs text-rose-600">{formErrors.capacity}</p>
                  ) : editingEvent ? (
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      Min capacity: {editingEvent.registered_count} (already registered)
                    </p>
                  ) : null}
                </div>
              </div>

              <div>
                <p className="block text-xs font-semibold text-slate-700">Event Cover Photo</p>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {EVENT_COVER_OPTIONS.map((cover) => {
                    const active = imageUrl === cover.url;
                    return (
                      <button
                        key={cover.id}
                        type="button"
                        onClick={() => setImageUrl(cover.url)}
                        className={`overflow-hidden rounded-lg border text-left transition-all ${
                          active
                            ? 'border-indigo-600 ring-2 ring-indigo-600/25'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <img
                          src={cover.url}
                          alt={cover.label}
                          referrerPolicy="no-referrer"
                          className="aspect-video w-full object-cover"
                        />
                        <span className="block truncate px-1.5 py-1 text-[11px] font-medium text-slate-700">
                          {cover.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={openToAll}
                  onChange={(e) => setOpenToAll(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                />
                <span>Open to all universities</span>
              </label>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="evt-description"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Description
                  </label>
                  <button
                    type="button"
                    disabled={draftBusy}
                    onClick={handleDraftDescription}
                    className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {draftBusy ? 'Drafting…' : 'Draft event description'}
                  </button>
                </div>
                <textarea
                  id="evt-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share agenda highlights, prerequisites, or what attendees should bring…"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                />
                <p className="mt-1 text-xs text-slate-500">
                  {draftSource === 'gemini'
                    ? 'Drafted with Gemini AI'
                    : 'Demo mock - no AI API connected'}
                </p>
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  disabled={formBusy}
                  onClick={() => setFormOpen(false)}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formBusy}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-indigo-700 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
                >
                  {formBusy
                    ? 'Saving…'
                    : editingEvent
                      ? 'Save Changes'
                      : 'Publish Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
