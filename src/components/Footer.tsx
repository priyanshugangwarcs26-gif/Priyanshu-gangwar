import { Download } from 'lucide-react';
import { Link } from './Router';

export function Footer() {
  const canDownload = typeof window !== 'undefined' && window.location.protocol !== 'file:';

  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <span className="font-display font-semibold text-slate-800">CampusPulse</span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span>Multi-university campus events, waitlists, and check-in portal</span>
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-5">
          <Link to="/" className="hover:text-slate-900 transition-colors">
            Events
          </Link>
          <Link to="/my-registrations" className="hover:text-slate-900 transition-colors">
            My Registrations
          </Link>
          <Link to="/organizer" className="hover:text-slate-900 transition-colors">
            Organizer Console
          </Link>
          {canDownload && (
            <>
              <a
                href="/campuspulse.html"
                download="campuspulse.html"
                className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:text-indigo-800"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download HTML
              </a>
              <a
                href="/campuspulse-source.zip"
                download="campuspulse-source.zip"
                className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Source (.zip)
              </a>
            </>
          )}
        </nav>
      </div>
    </footer>
  );
}
