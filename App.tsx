import { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { session } from './api';
import { AuditView } from './components/AuditView';
import { DevicesView } from './components/DevicesView';
import { LoginScreen } from './components/LoginScreen';
import { Sidebar, type View } from './components/Sidebar';
import { Brand } from './components/ui';

export default function App() {
  const [signedIn, setSignedIn] = useState(() => session.key() !== null);
  const [view, setView] = useState<View>('devices');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onUnauthorized = () => {
      session.clear();
      setSignedIn(false);
    };
    window.addEventListener('tether:unauthorized', onUnauthorized);
    return () => window.removeEventListener('tether:unauthorized', onUnauthorized);
  }, []);

  if (!signedIn) return <LoginScreen onSignedIn={() => setSignedIn(true)} />;

  return (
    <div className="min-h-screen">
      <Sidebar
        view={view}
        open={menuOpen}
        onView={setView}
        onClose={() => setMenuOpen(false)}
        onSignOut={() => {
          session.clear();
          setSignedIn(false);
        }}
      />
      <div className="md:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-ink/80 px-5 py-4 backdrop-blur md:hidden">
          <button
            onClick={() => setMenuOpen(true)}
            className="focus-ring rounded-md p-1.5 text-mute hover:text-text"
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>
          <Brand />
        </header>
        <main className="mx-auto max-w-6xl px-5 py-8 md:px-10 md:py-10">
          {view === 'devices' ? <DevicesView /> : <AuditView />}
        </main>
      </div>
    </div>
  );
}
