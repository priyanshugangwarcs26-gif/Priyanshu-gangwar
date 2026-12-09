import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronDown, Search } from 'lucide-react';
import { createAccount, getConfig, getUniversities, login } from '../api';
import type { University, User, UserRole } from '../types';
import { useToast } from '../components/Toast';
import { useRouter } from '../components/Router';
import { BrandLogo } from '../components/BrandLogo';

interface LoginPageProps {
  onAuthSuccess: (user: User) => void;
}

interface FormErrors {
  name?: string;
  roll_no?: string;
  email?: string;
  university_id?: string;
}

const CAMPUS_IMAGE_PATH = '/src/assets/images/campus_courtyard_atrium_1796795845077.jpg';

export function LoginPage({ onAuthSuccess }: LoginPageProps) {
  const { navigate } = useRouter();
  const { showToast } = useToast();

  const [universities, setUniversities] = useState<University[]>([]);
  const [mode, setMode] = useState<'signin' | 'create'>('signin');
  const [notFoundPrompt, setNotFoundPrompt] = useState(false);

  const [name, setName] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [email, setEmail] = useState('');
  const [universityId, setUniversityId] = useState('');
  const [role, setRole] = useState<UserRole>('student');

  const [inviteCode, setInviteCode] = useState('');
  const [organizerInviteRequired, setOrganizerInviteRequired] = useState(false);

  const [uniDropdownOpen, setUniDropdownOpen] = useState(false);
  const [uniSearch, setUniSearch] = useState('');
  const uniBoxRef = useRef<HTMLDivElement>(null);
  const uniSearchRef = useRef<HTMLInputElement>(null);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      getUniversities().catch(() => [] as University[]),
      getConfig().catch(() => ({ organizerInviteRequired: false, demoLoginEnabled: false })),
    ]).then(([list, cfg]) => {
      if (!active) return;
      setUniversities(Array.isArray(list) ? list : []);
      setOrganizerInviteRequired(Boolean(cfg?.organizerInviteRequired));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (uniBoxRef.current && !uniBoxRef.current.contains(e.target as Node)) {
        setUniDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (uniDropdownOpen) {
      window.setTimeout(() => uniSearchRef.current?.focus(), 20);
    }
  }, [uniDropdownOpen]);

  const filteredUniversities = useMemo(() => {
    const q = uniSearch.trim().toLowerCase();
    if (!q) return universities;
    return universities.filter((u) => u.name.toLowerCase().includes(q));
  }, [universities, uniSearch]);

  const selectedUniversity = useMemo(
    () => universities.find((u) => u.id === universityId) ?? null,
    [universities, universityId]
  );

  const validate = (): boolean => {
    const next: FormErrors = {};
    const trimmedName = name.trim();
    const trimmedRoll = rollNo.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      next.name = 'Full name is required.';
    } else if (trimmedName.length < 2) {
      next.name = 'Full name must be at least 2 characters.';
    }

    if (!trimmedRoll) {
      next.roll_no = 'Roll number is required.';
    } else if (!/^[A-Za-z0-9-/]+$/.test(trimmedRoll)) {
      next.roll_no = 'Use letters, numbers, hyphens (-), or slashes (/) only.';
    }

    if (!trimmedEmail) {
      next.email = 'University email is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      next.email = 'Enter a valid university email address.';
    }

    if (!universityId) {
      next.university_id = 'Select your university.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setNotFoundPrompt(false);

    try {
      if (mode === 'signin') {
        const res = await login({ email, roll_no: rollNo });
        if (res.notFound || !res.user) {
          setMode('create');
          setNotFoundPrompt(true);
          return;
        }
        onAuthSuccess(res.user);
        showToast({
          variant: 'success',
          title: `Welcome back, ${res.user.name}`,
          description: 'Signed in to your campus event portal.',
        });
        navigate('/', { replace: true });
      } else {
        const created = await createAccount({
          name,
          roll_no: rollNo,
          email,
          university_id: universityId,
          role,
          ...(inviteCode.trim() ? { invite_code: inviteCode.trim() } : {}),
        });
        onAuthSuccess(created);
        showToast({
          variant: 'success',
          title: `Account created for ${created.name}`,
          description: `Signed in as ${created.role}.`,
        });
        navigate('/', { replace: true });
      }
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Sign in failed',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:flex lg:items-center lg:justify-center lg:py-12">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12 lg:items-stretch">
        {/* Left editorial campus panel */}
        <div className="relative flex min-h-[220px] flex-col justify-between bg-slate-900 lg:col-span-5 lg:min-h-[600px]">
          {!imgFailed ? (
            <img
              src={CAMPUS_IMAGE_PATH}
              alt="Sunlit university campus courtyard and auditorium pavilion"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-800" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/25" />

          <div className="relative z-10 p-6 sm:p-8">
            <BrandLogo variant="inverse" />
          </div>

          <div className="relative z-10 p-6 sm:p-8">
            <h1 className="font-display text-2xl font-bold leading-tight text-white [text-wrap:balance] sm:text-3xl">
              Campus events, waitlists, and check-in across universities.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-200">
              Discover workshops, symposiums, and club meetups across participating campuses.
              Register in one click or manage attendance from the organizer console.
            </p>
            <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
              <span>NIRF Top 300 Campuses</span>
              <span aria-hidden="true">·</span>
              <span>Live Seat &amp; Waitlist Queue</span>
            </div>
          </div>
        </div>

        {/* Right sign-in / create-account panel */}
        <div className="p-6 sm:p-8 lg:col-span-7 lg:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                {mode === 'signin' ? 'Sign in to CampusPulse' : 'Create your campus account'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setMode((m) => (m === 'signin' ? 'create' : 'signin'));
                setNotFoundPrompt(false);
              }}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-800 whitespace-nowrap"
            >
              {mode === 'signin' ? 'New user? Create account' : 'Existing user? Sign in'}
            </button>
          </div>

          {notFoundPrompt && (
            <div
              role="status"
              className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900"
            >
              No existing account matched that email and roll number. Review your details below
              and click <strong>Create account &amp; sign in</strong> to continue.
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="login-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="login-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder="Asha Verma"
                  autoComplete="name"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'login-name-error' : undefined}
                  className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none ${
                    errors.name ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {errors.name && (
                  <p id="login-name-error" className="mt-1 text-xs text-rose-600">
                    {errors.name}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="login-roll"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Roll Number
                </label>
                <input
                  id="login-roll"
                  type="text"
                  value={rollNo}
                  onChange={(e) => {
                    setRollNo(e.target.value);
                    if (errors.roll_no) setErrors((prev) => ({ ...prev, roll_no: undefined }));
                  }}
                  placeholder="21CS045"
                  aria-invalid={Boolean(errors.roll_no)}
                  aria-describedby={errors.roll_no ? 'login-roll-error' : undefined}
                  className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none ${
                    errors.roll_no ? 'border-rose-400' : 'border-slate-300'
                  }`}
                />
                {errors.roll_no && (
                  <p id="login-roll-error" className="mt-1 text-xs text-rose-600">
                    {errors.roll_no}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-700"
              >
                University Email
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="asha.verma@dtu.ac.in"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                aria-describedby="login-email-hint"
                className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none ${
                  errors.email ? 'border-rose-400' : 'border-slate-300'
                }`}
              />
              {errors.email ? (
                <p id="login-email-hint" className="mt-1 text-xs text-rose-600">
                  {errors.email}
                </p>
              ) : (
                <p id="login-email-hint" className="mt-1 text-xs text-slate-500">
                  Use your university email (for example, name@dtu.ac.in or name@pit.edu.in).
                </p>
              )}
            </div>

            {/* Searchable University / College Dropdown (NIRF Top 300) */}
            <div ref={uniBoxRef} className="relative">
              <label
                id="login-uni-label"
                htmlFor="login-uni-trigger"
                className="block text-xs font-semibold text-slate-700"
              >
                University / College (NIRF Top 300)
              </label>
              <button
                id="login-uni-trigger"
                type="button"
                aria-haspopup="listbox"
                aria-expanded={uniDropdownOpen}
                aria-labelledby="login-uni-label login-uni-trigger"
                onClick={() => setUniDropdownOpen((o) => !o)}
                className={`mt-1.5 flex min-h-[42px] w-full items-center justify-between rounded-lg border bg-white px-3 py-2 text-left text-sm transition-colors ${
                  errors.university_id ? 'border-rose-400' : 'border-slate-300'
                } ${selectedUniversity ? 'text-slate-900' : 'text-slate-400'}`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Building2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="truncate">
                    {selectedUniversity
                      ? selectedUniversity.name
                      : 'Select your college or university'}
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                    uniDropdownOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {uniDropdownOpen && (
                <div className="absolute z-30 mt-1.5 w-full rounded-lg border border-slate-200 bg-white shadow-lg">
                  <div className="border-b border-slate-100 p-2">
                    <label htmlFor="login-uni-search" className="sr-only">
                      Search NIRF Top 300 colleges and universities
                    </label>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        ref={uniSearchRef}
                        id="login-uni-search"
                        type="text"
                        value={uniSearch}
                        onChange={(e) => setUniSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setUniDropdownOpen(false);
                        }}
                        placeholder="Search NIRF colleges & universities (e.g. IIT, NIT, DU, GLA)…"
                        className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <p className="mt-1.5 px-0.5 text-[11px] text-slate-500 tabular-nums">
                      Showing {filteredUniversities.length} of {universities.length} institutions
                    </p>
                  </div>
                  <ul
                    role="listbox"
                    aria-labelledby="login-uni-label"
                    className="max-h-56 overflow-y-auto py-1"
                  >
                    {filteredUniversities.length === 0 ? (
                      <li className="px-3 py-2 text-xs text-slate-500">
                        No colleges or universities match “{uniSearch}”.
                      </li>
                    ) : (
                      filteredUniversities.map((uni) => {
                        const selected = uni.id === universityId;
                        return (
                          <li key={uni.id} role="option" aria-selected={selected}>
                            <button
                              type="button"
                              onClick={() => {
                                setUniversityId(uni.id);
                                setUniDropdownOpen(false);
                                setUniSearch('');
                                if (errors.university_id) {
                                  setErrors((prev) => ({ ...prev, university_id: undefined }));
                                }
                              }}
                              className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                                selected
                                  ? 'bg-indigo-50 font-semibold text-indigo-800'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span className="truncate">{uni.name}</span>
                              {selected && (
                                <span className="text-xs font-medium text-indigo-700 shrink-0">
                                  Selected
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })
                    )}
                  </ul>
                </div>
              )}

              {errors.university_id && (
                <p className="mt-1 text-xs text-rose-600">{errors.university_id}</p>
              )}
            </div>

            {/* Role Selector */}
            <fieldset>
              <legend className="block text-xs font-semibold text-slate-700">Role</legend>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'student', label: 'Student' },
                    { value: 'organizer', label: 'Organizer' },
                  ] as const
                ).map((option) => {
                  const active = role === option.value;
                  return (
                    <label
                      key={option.value}
                      className={`flex min-h-[42px] cursor-pointer items-center justify-center rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="role"
                        value={option.value}
                        checked={active}
                        onChange={() => setRole(option.value)}
                        className="sr-only"
                      />
                      {option.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {mode === 'create' && role === 'organizer' && organizerInviteRequired && (
              <div>
                <label
                  htmlFor="login-invite-code"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Organizer invite code
                </label>
                <input
                  id="login-invite-code"
                  type="password"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="Enter campus organizer invite code"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-800 disabled:opacity-50"
            >
              {submitting
                ? mode === 'signin'
                  ? 'Signing in…'
                  : 'Creating account…'
                : mode === 'signin'
                  ? 'Sign in'
                  : 'Create account & sign in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
