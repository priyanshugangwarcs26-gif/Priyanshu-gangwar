import { CalendarOff, CheckCircle2, Clock, Users } from 'lucide-react';
import type { EventView, RegistrationStatus } from '../types';

export function EventStatusBadge({ event }: { event: EventView }) {
  if (event.is_past) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
        <CalendarOff className="h-3.5 w-3.5" aria-hidden="true" />
        Ended
      </span>
    );
  }

  if (event.seats_remaining === 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 whitespace-nowrap shrink-0">
        <Users className="h-3.5 w-3.5" aria-hidden="true" />
        Full - Waitlist
      </span>
    );
  }

  if (event.seats_remaining <= 3) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap shrink-0">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        Few seats left
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      Open
    </span>
  );
}

export function RegistrationStatusBadge({
  status,
  waitlistPosition,
}: {
  status: RegistrationStatus;
  waitlistPosition?: number | null;
}) {
  if (status === 'registered') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Registered
      </span>
    );
  }

  if (status === 'waitlisted') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap shrink-0">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        {waitlistPosition ? `Waitlist #${waitlistPosition}` : 'Waitlisted'}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
      <CalendarOff className="h-3.5 w-3.5" aria-hidden="true" />
      Cancelled
    </span>
  );
}
