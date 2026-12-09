import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Calendar, Globe, MapPin, RotateCcw, Search } from 'lucide-react';
import { getEvents, getUniversities } from '../api';
import type { EventView, University, User } from '../types';
import { formatEventDate } from '../utils/date';
import { EventStatusBadge } from '../components/StatusLabel';
import { EventImage } from '../components/EventImage';
import { useRouter } from '../components/Router';

interface EventsPageProps {
  user: User;
}

type ScopeMode = 'my' | 'all';
type DateFilter = 'all' | 'upcoming' | 'week' | 'past';
type SortOrder = 'soonest' | 'latest';

export function EventsPage({ user }: EventsPageProps) {
  const { navigate } = useRouter();

  const [events, setEvents] = useState<EventView[]>([]);
  const [universities, setUniversities] = useState<University[]>([]);
  const [loading, setLoading] = useState(true);

  const [scope, setScope] = useState<ScopeMode>('my');
  const [universityFilter, setUniversityFilter] = useState<string>(user.university_id);
  const [searchQuery, setSearchQuery] = useState('');
  const [venueFilter, setVenueFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('soonest');
  const [visibleCount, setVisibleCount] = useState(24);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([getEvents(), getUniversities()])
      .then(([evts, unis]) => {
        if (!active) return;
        setEvents(evts);
        setUniversities(unis);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.id]);

  // Keep university dropdown aligned with scope toggle
  const handleScopeChange = (nextScope: ScopeMode) => {
    setScope(nextScope);
    if (nextScope === 'my') {
      setUniversityFilter(user.university_id);
    } else {
      setUniversityFilter('all');
    }
  };

  const handleUniversitySelect = (value: string) => {
    setUniversityFilter(value);
    if (value === user.university_id) {
      setScope('my');
    } else {
      setScope('all');
    }
  };

  const distinctVenues = useMemo(() => {
    const set = new Set(events.map((e) => e.venue));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [events]);

  const userUniversityName = useMemo(
    () => universities.find((u) => u.id === user.university_id)?.name ?? 'My University',
    [universities, user.university_id]
  );

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    const weekLater = now + 7 * 24 * 60 * 60 * 1000;

    return events
      .filter((evt) => {
        if (scope === 'my' && evt.university_id !== user.university_id) {
          return false;
        }
        if (scope === 'all' && universityFilter !== 'all' && evt.university_id !== universityFilter) {
          return false;
        }
        if (q && !evt.title.toLowerCase().includes(q)) {
          return false;
        }
        if (venueFilter !== 'all' && evt.venue !== venueFilter) {
          return false;
        }

        const time = new Date(evt.start_at).getTime();
        if (dateFilter === 'upcoming' && time < now) return false;
        if (dateFilter === 'past' && time >= now) return false;
        if (dateFilter === 'week' && (time < now || time > weekLater)) return false;

        return true;
      })
      .sort((a, b) => {
        const diff = new Date(a.start_at).getTime() - new Date(b.start_at).getTime();
        return sortOrder === 'soonest' ? diff : -diff;
      });
  }, [events, scope, user.university_id, universityFilter, searchQuery, venueFilter, dateFilter, sortOrder]);

  const featuredEvent = useMemo(() => {
    if (searchQuery.trim() !== '' || venueFilter !== 'all' || dateFilter !== 'all') {
      return null;
    }
    return filteredEvents.find((e) => !e.is_past) ?? null;
  }, [filteredEvents, searchQuery, venueFilter, dateFilter]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    venueFilter !== 'all' ||
    dateFilter !== 'all' ||
    scope !== 'my';

  const resetFilters = () => {
    setScope('my');
    setUniversityFilter(user.university_id);
    setSearchQuery('');
    setVenueFilter('all');
    setDateFilter('all');
    setSortOrder('soonest');
    setVisibleCount(24);
  };

  useEffect(() => {
    setVisibleCount(24);
  }, [scope, universityFilter, searchQuery, venueFilter, dateFilter, sortOrder]);

  const visibleEvents = useMemo(
    () => filteredEvents.slice(0, visibleCount),
    [filteredEvents, visibleCount]
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      {/* Page Header + Scope Segmented Control */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance] sm:text-3xl">
            Campus Events
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Showing events for{' '}
            <span className="font-medium text-slate-900">
              {scope === 'my'
                ? userUniversityName
                : universityFilter === 'all'
                  ? 'All Participating Universities'
                  : universities.find((u) => u.id === universityFilter)?.name ?? 'Selected University'}
            </span>
          </p>
        </div>

        <div
          role="group"
          aria-label="University scope"
          className="inline-flex w-full rounded-lg border border-slate-200 bg-slate-100 p-1 sm:w-auto"
        >
          <button
            type="button"
            onClick={() => handleScopeChange('my')}
            className={`flex-1 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-initial ${
              scope === 'my'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My university
          </button>
          <button
            type="button"
            onClick={() => handleScopeChange('all')}
            className={`flex-1 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-initial ${
              scope === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All universities
          </button>
        </div>
      </div>

      {/* Featured Upcoming Event Spotlight */}
      {!loading && featuredEvent && (
        <section
          aria-label="Featured upcoming event"
          className="mt-6 grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white lg:grid-cols-12 lg:items-stretch"
        >
          <div className="relative aspect-video overflow-hidden bg-slate-100 lg:col-span-6 lg:aspect-auto lg:min-h-[290px]">
            <EventImage
              title={featuredEvent.title}
              imageUrl={featuredEvent.image_url}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-indigo-700">
                  Featured upcoming event
                </span>
                <EventStatusBadge event={featuredEvent} />
              </div>

              <h2 className="mt-2.5 font-display text-xl font-bold leading-snug text-slate-900 [text-wrap:balance] sm:text-2xl">
                <button
                  type="button"
                  onClick={() => navigate(`/events/${featuredEvent.id}`)}
                  className="text-left hover:text-indigo-700 focus:outline-none"
                >
                  <span className="line-clamp-2">{featuredEvent.title}</span>
                </button>
              </h2>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                  {featuredEvent.university_name}
                </span>
                {featuredEvent.open_to_all && (
                  <span className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 whitespace-nowrap">
                    <Globe className="h-3 w-3" aria-hidden="true" />
                    Open to all
                  </span>
                )}
              </div>

              {featuredEvent.description && (
                <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600">
                  {featuredEvent.description}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {formatEventDate(featuredEvent.start_at)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {featuredEvent.venue}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <span className="text-xs font-semibold text-slate-800 tabular-nums">
                {featuredEvent.seats_remaining} of {featuredEvent.capacity} seats left
              </span>
              <button
                type="button"
                onClick={() => navigate(`/events/${featuredEvent.id}`)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 whitespace-nowrap"
              >
                View event &amp; register
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Filter Toolbar */}
      <section
        aria-label="Filter and sort events"
        className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12"
      >
        <div className="lg:col-span-4">
          <label htmlFor="events-search" className="block text-xs font-semibold text-slate-700">
            Search by title
          </label>
          <div className="relative mt-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="events-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search robotics, systems, contest…"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="events-university-filter"
            className="block text-xs font-semibold text-slate-700"
          >
            University
          </label>
          <select
            id="events-university-filter"
            value={universityFilter}
            onChange={(e) => handleUniversitySelect(e.target.value)}
            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          >
            <option value="all">All universities</option>
            {universities.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="events-venue-filter" className="block text-xs font-semibold text-slate-700">
            Venue
          </label>
          <select
            id="events-venue-filter"
            value={venueFilter}
            onChange={(e) => setVenueFilter(e.target.value)}
            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          >
            <option value="all">All venues</option>
            {distinctVenues.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="events-date-filter" className="block text-xs font-semibold text-slate-700">
            Date range
          </label>
          <select
            id="events-date-filter"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilter)}
            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          >
            <option value="all">All dates</option>
            <option value="upcoming">Upcoming only</option>
            <option value="week">Next 7 days</option>
            <option value="past">Past events</option>
          </select>
        </div>

        <div className="lg:col-span-1">
          <label htmlFor="events-sort" className="block text-xs font-semibold text-slate-700">
            Sort
          </label>
          <select
            id="events-sort"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as SortOrder)}
            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          >
            <option value="soonest">Soonest</option>
            <option value="latest">Latest</option>
          </select>
        </div>
      </section>

      {/* Result Count & Active Reset */}
      {!loading && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span className="tabular-nums">
            {filteredEvents.length} {filteredEvents.length === 1 ? 'event' : 'events'} found
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 hover:text-indigo-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset filters
            </button>
          )}
        </div>
      )}

      {/* Event Grid */}
      {loading ? (
        <div
          aria-label="Loading events"
          className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <div className="aspect-video w-full animate-pulse bg-slate-200" />
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="h-5 w-3/4 animate-pulse rounded bg-slate-200" />
                  <div className="mt-3 h-3.5 w-1/2 animate-pulse rounded bg-slate-100" />
                  <div className="mt-4 h-3.5 w-2/3 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
                  <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
                  <div className="h-5 w-20 animate-pulse rounded bg-slate-200" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <Calendar className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No events match your current filters
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            Try switching to “All universities” or clearing your search and date filters to
            browse other campus sessions.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {scope === 'my' && (
              <button
                type="button"
                onClick={() => handleScopeChange('all')}
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-800"
              >
                View all universities
              </button>
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Reset filters
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visibleEvents.map((event) => {
              const isRegistered = event.user_registration?.status === 'registered';
              const isWaitlisted = event.user_registration?.status === 'waitlisted';
              const fillPct =
                event.capacity > 0
                  ? Math.min(100, Math.round((event.registered_count / event.capacity) * 100))
                  : 0;

              return (
                <article
                  key={event.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300"
                >
                  {/* Event Photography Header */}
                  <button
                    type="button"
                    onClick={() => navigate(`/events/${event.id}`)}
                    aria-label={`View ${event.title}`}
                    className="relative aspect-video w-full overflow-hidden bg-slate-100 text-left focus:outline-none"
                  >
                    <EventImage
                      title={event.title}
                      imageUrl={event.image_url}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      {/* Card leads with primary title */}
                      <h2 className="font-display text-base font-semibold leading-snug text-slate-900 group-hover:text-indigo-700">
                        <button
                          type="button"
                          onClick={() => navigate(`/events/${event.id}`)}
                          className="text-left focus:outline-none"
                        >
                          <span className="line-clamp-3">{event.title}</span>
                        </button>
                      </h2>

                      {/* University badge & Open to all badge */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {event.university_name}
                        </span>
                        {event.open_to_all && (
                          <span className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 whitespace-nowrap">
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            Open to all
                          </span>
                        )}
                      </div>

                      {/* Date & Venue metadata */}
                      <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="tabular-nums">{formatEventDate(event.start_at)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="truncate">{event.venue}</span>
                        </div>
                      </div>
                    </div>

                    {/* Footer: seat progress + status + view link */}
                    <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-3.5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-700 tabular-nums">
                            {event.seats_remaining} of {event.capacity} left
                          </span>
                          <EventStatusBadge event={event} />
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full transition-all duration-200 ${
                              event.is_past
                                ? 'bg-slate-400'
                                : event.seats_remaining === 0
                                  ? 'bg-rose-600'
                                  : event.seats_remaining <= 3
                                    ? 'bg-amber-500'
                                    : 'bg-indigo-700'
                            }`}
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-500">
                          {isRegistered
                            ? 'You are registered'
                            : isWaitlisted
                              ? `Waitlist #${event.user_waitlist_position}`
                              : event.waitlisted_count > 0
                                ? `${event.waitlisted_count} on waitlist`
                                : ' '}
                        </span>
                        <button
                          type="button"
                          onClick={() => navigate(`/events/${event.id}`)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-800 whitespace-nowrap"
                        >
                          View details
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredEvents.length > visibleCount && (
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 24)}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-slate-200 bg-white px-5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Show more events ({filteredEvents.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
