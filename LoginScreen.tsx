import { type FormEvent, useState } from 'react';
import { api, session } from '../api';
import { Brand } from './ui';

interface Props {
  onSignedIn: () => void;
}

export function LoginScreen({ onSignedIn }: Props) {
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!key.trim()) return;
    setBusy(true);
    setError(null);
    session.set(key.trim());
    try {
      await api.devices({ q: '', online: 'all', state: 'all' });
      onSignedIn();
    } catch {
      session.clear();
      setError('The server did not accept that key.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center px-6">
      <form onSubmit={submit} className="w-full max-w-sm">
        <div className="mb-10">
          <Brand />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Sign in to the control panel</h1>
        <p className="mt-2 text-sm text-mute">Enter the admin key configured on the server.</p>
        <input
          type="password"
          autoFocus
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="Admin API key"
          autoComplete="off"
          className="focus-ring mt-6 w-full rounded-lg border border-line bg-panel px-4 py-3 font-mono text-sm placeholder:text-mute/60"
        />
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
        <button
          disabled={busy}
          className="focus-ring mt-4 w-full rounded-lg bg-accent px-4 py-3 text-sm font-medium text-ink transition hover:bg-[#B497FF] disabled:opacity-60"
        >
          {busy ? 'Checking…' : 'Continue'}
        </button>
      </form>
    </div>
  );
}
