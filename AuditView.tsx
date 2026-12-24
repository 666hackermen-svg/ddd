import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../api';
import type { AuditEntry } from '../types';

const ROW = 'lg:grid-cols-[170px_minmax(0,1.2fr)_120px_minmax(0,1.4fr)_minmax(0,1.6fr)]';

export function AuditView() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setEntries((await api.audit(200)).entries);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 10000);
    return () => window.clearInterval(id);
  }, [load]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
          <p className="mt-1 text-sm text-mute">Commands, enrollments and rejected requests, newest first.</p>
        </div>
        <button
          onClick={load}
          className="focus-ring inline-flex items-center gap-2 rounded-lg border border-line px-3.5 py-2 text-sm text-mute hover:text-text"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-6 text-sm text-danger">
          Could not load the audit log.
        </p>
      )}

      <div className="mt-8 overflow-hidden rounded-xl border border-line">
        <div className={`hidden gap-4 border-b border-line bg-panel px-5 py-3 text-xs text-mute lg:grid ${ROW}`}>
          <span>Time</span>
          <span>Action</span>
          <span>Actor</span>
          <span>Device</span>
          <span>Details</span>
        </div>
        <ul>
          {entries.map((e) => (
            <li
              key={e.id}
              className={`grid gap-1 border-b border-line/70 px-5 py-3.5 text-sm last:border-0 lg:items-center lg:gap-4 ${ROW}`}
            >
              <span className="text-mute">{new Date(e.at).toLocaleString()}</span>
              <span className="font-mono text-xs text-text">{e.action}</span>
              <span className="text-mute">{e.actor}</span>
              <span className="truncate font-mono text-xs text-mute">{e.deviceId ?? '—'}</span>
              <span className="truncate font-mono text-xs text-mute">
                {Object.keys(e.details ?? {}).length ? JSON.stringify(e.details) : '—'}
              </span>
            </li>
          ))}
        </ul>
        {entries.length === 0 && !loading && (
          <p className="px-5 py-12 text-center text-sm text-mute">No activity yet.</p>
        )}
      </div>
    </>
  );
}
