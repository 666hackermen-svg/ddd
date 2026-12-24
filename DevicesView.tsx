import { useCallback, useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { api } from '../api';
import type { Device, Summary } from '../types';
import { DeviceDrawer } from './DeviceDrawer';
import { EnrollModal } from './EnrollModal';
import { relativeTime, StateBadge, StatusDot } from './ui';

type OnlineFilter = 'all' | 'online' | 'offline';
type StateFilter = 'all' | 'active' | 'revoked';

const ONLINE_OPTIONS: { value: OnlineFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
];

const STATE_OPTIONS: { value: StateFilter; label: string }[] = [
  { value: 'all', label: 'Any state' },
  { value: 'active', label: 'Active' },
  { value: 'revoked', label: 'Revoked' },
];

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-panel p-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`focus-ring rounded-md px-3 py-1.5 text-sm transition-colors ${
            value === o.value ? 'bg-raised text-text' : 'text-mute hover:text-text'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Stat({ label, value, danger = false }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="px-5 py-4">
      <dt className="text-sm text-mute">{label}</dt>
      <dd className={`mt-1 font-mono text-2xl ${danger ? 'text-danger' : 'text-text'}`}>{value}</dd>
    </div>
  );
}

export function DevicesView() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [online, setOnline] = useState<OnlineFilter>('all');
  const [state, setState] = useState<StateFilter>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Debounce the search box so each keystroke does not hit the server.
  useEffect(() => {
    const t = window.setTimeout(() => setQ(search.trim()), 250);
    return () => window.clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    try {
      const res = await api.devices({ q, online, state });
      setDevices(res.devices);
      setSummary(res.summary);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoaded(true);
    }
  }, [q, online, state]);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 5000);
    return () => window.clearInterval(id);
  }, [load]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Devices</h1>
          <p className="mt-1 text-sm text-mute">
            Applications that check in with this server. The list refreshes every five seconds.
          </p>
        </div>
        <button
          onClick={() => setEnrolling(true)}
          className="focus-ring inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-[#B497FF]"
        >
          <Plus size={16} />
          Enroll device
        </button>
      </div>

      {summary && (
        <dl className="mt-8 grid grid-cols-3 divide-x divide-line rounded-xl border border-line bg-panel/60">
          <Stat label="Registered" value={summary.total} />
          <Stat label="Online" value={summary.online} />
          <Stat label="Revoked" value={summary.revoked} danger />
        </dl>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <label className="relative flex min-w-[220px] flex-1 items-center rounded-lg border border-line bg-panel focus-within:border-accent/60">
          <Search size={16} className="ml-3 text-mute" aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, device ID or host"
            className="w-full bg-transparent px-3 py-2.5 text-sm placeholder:text-mute/70 focus:outline-none"
          />
        </label>
        <Segmented value={online} options={ONLINE_OPTIONS} onChange={setOnline} />
        <Segmented value={state} options={STATE_OPTIONS} onChange={setState} />
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-line">
        <div className="hidden gap-4 border-b border-line bg-panel px-5 py-3 text-xs text-mute md:grid md:grid-cols-[12px_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_110px]">
          <span />
          <span>Application</span>
          <span>Host</span>
          <span>Last heartbeat</span>
          <span>State</span>
        </div>

        <ul>
          {devices.map((d) => (
            <li key={d.id}>
              <button
                onClick={() => setSelected(d.id)}
                className="focus-ring grid w-full grid-cols-[12px_minmax(0,1fr)_auto] items-center gap-4 border-b border-line/70 px-5 py-4 text-left transition-colors last:border-0 hover:bg-raised/60 md:grid-cols-[12px_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_110px]"
              >
                <StatusDot online={d.online} revoked={d.state === 'revoked'} />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{d.exeName}</span>
                  <span className="block truncate font-mono text-xs text-mute">{d.id}</span>
                  <span className="block text-xs text-mute md:hidden">{relativeTime(d.lastHeartbeat)}</span>
                </span>
                <span className="hidden truncate text-sm text-mute md:block">{d.hostname || '—'}</span>
                <span className="hidden text-sm text-mute md:block">{relativeTime(d.lastHeartbeat)}</span>
                <StateBadge state={d.state} />
              </button>
            </li>
          ))}
        </ul>

        {loaded && devices.length === 0 && (
          <p className="px-5 py-12 text-center text-sm text-mute">
            {summary?.total
              ? 'No devices match these filters.'
              : 'No devices yet. Enroll an application to see it here.'}
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          Could not load devices. Retrying…
        </p>
      )}

      {selected && <DeviceDrawer deviceId={selected} onClose={() => setSelected(null)} onChanged={load} />}
      {enrolling && <EnrollModal onClose={() => setEnrolling(false)} />}
    </>
  );
}
