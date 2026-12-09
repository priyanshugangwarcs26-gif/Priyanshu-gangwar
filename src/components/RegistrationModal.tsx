import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { EventView, RegistrationDetails, User } from '../types';
import { formatEventDate } from '../utils/date';

interface RegistrationModalProps {
  open: boolean;
  event: EventView;
  user: User;
  busy?: boolean;
  onSubmit: (details: RegistrationDetails) => Promise<void>;
  onCancel: () => void;
}

interface FormErrors {
  name?: string;
  course?: string;
  branch?: string;
  roll_no?: string;
}

const COURSE_OPTIONS = [
  'B.Tech',
  'B.E',
  'M.Tech',
  'BCA',
  'MCA',
  'B.Sc',
  'M.Sc',
  'BBA',
  'MBA',
  'B.A',
  'B.Com',
  'Ph.D',
  'Other',
];

const BRANCH_SUGGESTIONS = [
  'Computer Science & Engineering',
  'Information Technology',
  'Artificial Intelligence & Machine Learning',
  'Data Science',
  'Electronics & Communication Engineering',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Biotechnology',
  'Physics',
  'Mathematics',
  'Commerce & Finance',
  'Management Studies',
];

export function RegistrationModal({
  open,
  event,
  user,
  busy = false,
  onSubmit,
  onCancel,
}: RegistrationModalProps) {
  const [name, setName] = useState(user.name);
  const [course, setCourse] = useState('');
  const [branch, setBranch] = useState('');
  const [rollNo, setRollNo] = useState(user.roll_no);
  const [errors, setErrors] = useState<FormErrors>({});

  const courseSelectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(user.name);
    setRollNo(user.roll_no);
    setCourse('');
    setBranch('');
    setErrors({});
    window.setTimeout(() => courseSelectRef.current?.focus(), 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, user.name, user.roll_no, busy, onCancel]);

  if (!open) return null;

  const isWaitlist = event.seats_remaining === 0;

  const validate = (): boolean => {
    const next: FormErrors = {};
    const trimmedName = name.trim();
    const trimmedBranch = branch.trim();
    const trimmedRoll = rollNo.trim();

    if (!trimmedName) {
      next.name = 'Full name is required.';
    } else if (trimmedName.length < 2) {
      next.name = 'Full name must be at least 2 characters.';
    }

    if (!course) {
      next.course = 'Select your course.';
    }

    if (!trimmedBranch) {
      next.branch = 'Branch / specialization is required.';
    } else if (trimmedBranch.length < 2) {
      next.branch = 'Enter a valid branch name.';
    }

    if (!trimmedRoll) {
      next.roll_no = 'Roll number is required.';
    } else if (!/^[A-Za-z0-9-/]+$/.test(trimmedRoll)) {
      next.roll_no = 'Use letters, numbers, hyphens (-), or slashes (/) only.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    await onSubmit({
      name: name.trim(),
      course,
      branch: branch.trim(),
      roll_no: rollNo.trim().toUpperCase(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reg-modal-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="reg-modal-title" className="font-display text-lg font-bold text-slate-900">
              {isWaitlist ? 'Join Event Waitlist' : 'Event Registration Details'}
            </h2>
            <p className="mt-1 text-xs text-slate-600 line-clamp-2">
              {event.title} · <span className="tabular-nums">{formatEventDate(event.start_at)}</span>
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close registration form"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700">
              Full Name
            </label>
            <input
              id="reg-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
              }}
              placeholder="Asha Verma"
              className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none ${
                errors.name ? 'border-rose-400' : 'border-slate-300'
              }`}
            />
            {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-course" className="block text-xs font-semibold text-slate-700">
                Course
              </label>
              <select
                ref={courseSelectRef}
                id="reg-course"
                value={course}
                onChange={(e) => {
                  setCourse(e.target.value);
                  if (errors.course) setErrors((p) => ({ ...p, course: undefined }));
                }}
                className={`mt-1 min-h-[40px] w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none ${
                  errors.course ? 'border-rose-400' : 'border-slate-300'
                }`}
              >
                <option value="">Select course</option>
                {COURSE_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {errors.course && <p className="mt-1 text-xs text-rose-600">{errors.course}</p>}
            </div>

            <div>
              <label htmlFor="reg-roll" className="block text-xs font-semibold text-slate-700">
                Roll Number
              </label>
              <input
                id="reg-roll"
                type="text"
                value={rollNo}
                onChange={(e) => {
                  setRollNo(e.target.value);
                  if (errors.roll_no) setErrors((p) => ({ ...p, roll_no: undefined }));
                }}
                placeholder="21CS045"
                className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none ${
                  errors.roll_no ? 'border-rose-400' : 'border-slate-300'
                }`}
              />
              {errors.roll_no && <p className="mt-1 text-xs text-rose-600">{errors.roll_no}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="reg-branch" className="block text-xs font-semibold text-slate-700">
              Branch / Specialization
            </label>
            <input
              id="reg-branch"
              type="text"
              list="branch-suggestions"
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                if (errors.branch) setErrors((p) => ({ ...p, branch: undefined }));
              }}
              placeholder="e.g. Computer Science & Engineering"
              className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none ${
                errors.branch ? 'border-rose-400' : 'border-slate-300'
              }`}
            />
            <datalist id="branch-suggestions">
              {BRANCH_SUGGESTIONS.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
            {errors.branch && <p className="mt-1 text-xs text-rose-600">{errors.branch}</p>}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end sm:gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`inline-flex min-h-[40px] items-center justify-center rounded-lg px-5 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
                isWaitlist
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-indigo-700 hover:bg-indigo-800'
              }`}
            >
              {busy
                ? 'Submitting…'
                : isWaitlist
                  ? 'Confirm Waitlist Entry'
                  : 'Confirm Registration'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
