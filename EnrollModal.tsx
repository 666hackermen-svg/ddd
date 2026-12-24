import { type FormEvent, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { api } from '../api';

export function EnrollModal({ onClose }: { onClose: () => void }) {
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ token: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await api.enrollmentToken(label.trim()));
    } catch {
      setError('The token could not be created.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!result) return;
    await navigator.clipboard.writeText(result.token);
    setCopied(true);
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center px-5">
      <button aria-label="Dismiss" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Enroll a device"
        className="relative w-full max-w-md rounded-2xl border border-line bg-panel p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Enroll a device</h2>
            <p className="mt-1 text-sm text-mute">
              Creates a single-use token. The application exchanges it once for its own identity.
            </p>
          </div>
          <button onClick={onClose} className="focus-ring rounded-md p-1.5 text-mute hover:text-text" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {!result ? (
          <form onSubmit={create} className="mt-6 space-y-4">
            <label className="block text-sm">
              <span className="text-mute">Label</span>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={80}
                placeholder="Finance laptop 07"
                className="focus-ring mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-sm placeholder:text-mute/60"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <button
              disabled={busy}
              className="focus-ring w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-ink hover:bg-[#B497FF] disabled:opacity-60"
            >
              {busy ? 'Creating…' : 'Create token'}
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-mute">
              Copy it now. It is shown once and expires {new Date(result.expiresAt).toLocaleString()}.
            </p>
            <code className="block break-all rounded-lg border border-line bg-ink p-3 font-mono text-xs">
              {result.token}
            </code>
            <button
              onClick={copy}
              className="focus-ring inline-flex items-center gap-2 rounded-lg border border-line px-4 py-2.5 text-sm hover:bg-raised"
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'Copied' : 'Copy token'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
