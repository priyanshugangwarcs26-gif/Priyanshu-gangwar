import { useEffect, useMemo, useState } from 'react';
import { getCurrentUser, getUniversities, logout } from './api';
import type { University, User } from './types';
import { RouterProvider, useRouter } from './components/Router';
import { ToastProvider, useToast } from './components/Toast';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { LoginPage } from './pages/LoginPage';
import { EventsPage } from './pages/EventsPage';
import { EventDetailsPage } from './pages/EventDetailsPage';
import { MyRegistrationsPage } from './pages/MyRegistrationsPage';
import { OrganizerConsolePage } from './pages/OrganizerConsolePage';

function AppShell() {
  const { path, navigate } = useRouter();
  const { showToast } = useToast();

  const [user, setUser] = useState<User | null>(null);
  const [universities, setUniversities] = useState<University[]>([]);
  const [bootstrapping, setBootstrapping] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([getCurrentUser(), getUniversities()])
      .then(([current, unis]) => {
        if (!active) return;
        setUser(current ?? null);
        setUniversities(Array.isArray(unis) ? unis : []);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
      })
      .finally(() => {
        if (active) setBootstrapping(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Auth route guard: logged-out visitors redirect to /login from every other route
  useEffect(() => {
    if (bootstrapping) return;
    if (!user && path !== '/login') {
      navigate('/login', { replace: true });
    } else if (user && path === '/login') {
      navigate('/', { replace: true });
    }
  }, [bootstrapping, user, path, navigate]);

  const universityName = useMemo(() => {
    if (!user) return '';
    return (
      universities.find((u) => u.id === user.university_id)?.name ?? 'Participating University'
    );
  }, [universities, user]);

  const handleLogout = async () => {
    await logout();
    setUser(null);
    showToast({
      variant: 'info',
      title: 'Signed out',
      description: 'Sign in or pick a demo account to continue.',
    });
    navigate('/login', { replace: true });
  };

  if (bootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-700" />
      </div>
    );
  }

  if (!user) {
    return <LoginPage onAuthSuccess={setUser} />;
  }

  const eventMatch = path.match(/^\/events\/([^/]+)$/);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar user={user} universityName={universityName} onLogout={handleLogout} />

      <div className="flex-1">
        {path === '/' ? (
          <EventsPage user={user} />
        ) : eventMatch ? (
          <EventDetailsPage eventId={decodeURIComponent(eventMatch[1])} user={user} />
        ) : path === '/my-registrations' ? (
          <MyRegistrationsPage user={user} />
        ) : path === '/organizer' ? (
          <OrganizerConsolePage user={user} />
        ) : (
          <EventsPage user={user} />
        )}
      </div>

      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <ToastProvider>
        <AppShell />
      </ToastProvider>
    </RouterProvider>
  );
}
