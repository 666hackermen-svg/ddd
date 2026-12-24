import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Check, Copy, Eye, type LucideIcon, Power, RotateCcw, ShieldOff, X } from 'lucide-react';
import { api, ApiError } from '../api';
import type { CommandType, DeviceDetail } from '../types';
import { COMMAND_LABEL, CommandStatusText, relativeTime, StateBadge, StatusDot } from './ui';

const ERROR_TEXT: Record<string, string> = {
  already_revoked: 'This application is already revoked.',
  device_not_found: 'This device no longer exists.',
};

const CONSEQUENCE: Partial<Record<CommandType, string>> = {
  TERMINATE:
    'The application shuts down gracefully at its next check-in, usually within 15 seconds. It can start again normally.',
  REVOKE:
    'The application shuts down at its next check-in and will not start again until you reactivate it.',
};

interface Props {
  deviceId: string;
  onClose: () => void;
  onChanged: () => void;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-mute">{label}</dt>
      <dd className="mt-1 text-text">{children}</dd>
    </div>
  );
}

export function DeviceDrawer({ deviceId, onClose, onChanged }: Props) {
  const [detail, setDetail] = useState<DeviceDetail | null>(null);
  const [confirming, setConfirming] = useState<CommandType | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetail(await api.device(deviceId));
    } catch (err) {
      const text = err instanceof ApiError ? ERROR_TEXT[err.code] : undefined;
      setNotice({ tone: 'err', text: text ?? 'Could not load this device.' });
    }
  }, [deviceId]);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 3000);
    return () => window.clearInterval(id);
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function send(type: CommandType) {
    setBusy(true);
    setNotice(null);
    setConfirming(null);
    try {
      await api.command(deviceId, type);
      setNotice({ tone: 'ok', text: `${COMMAND_LABEL[type]} sent. Waiting for the application to confirm.` });
      await load();
      onChanged();
    } catch (err) {
      const text = err instanceof ApiError ? ERROR_TEXT[err.code] : undefined;
      setNotice({ tone: 'err', text: text ?? 'The command could not be sent. Try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function copyId() {
    await navigator.clipboard.writeText(deviceId);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  const revoked = detail?.state === 'revoked';
  const waiting = detail?.commands.some((c) => c.status === 'pending' || c.status === 'delivered') ?? false;
  const statusEntries = Object.entries(detail?.execStatus ?? {});

  const actions: { type: CommandType; label: string; icon: LucideIcon; disabled: boolean; style: string }[] = [
    {
      type: 'TERMINATE',
      label: 'Terminate',
      icon: Power,
      disabled: busy,
      style: 'border-danger/40 text-danger hover:bg-danger/10',
    },
    {
      type: 'REVOKE',
      label: 'Revoke',
      icon: ShieldOff,
      disabled: busy || revoked,
      style: 'border-danger/40 text-danger hover:bg-danger/10',
    },
    {
      type: 'REACTIVATE',
      label: 'Reactivate',
      icon: RotateCcw,
      disabled: busy,
      style: 'border-accent/40 text-accent hover:bg-accent/10',
    },
    { type: 'STATUS', label: 'View status', icon: Eye, disabled: busy, style: 'border-line text-text hover:bg-raised' },
  ];

  function onAction(type: CommandType) {
    if (type === 'TERMINATE' || type === 'REVOKE') setConfirming(type);
    else send(type);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button aria-label="Dismiss" className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Device details"
        className="relative flex h-full w-full max-w-md animate-drawerIn flex-col overflow-y-auto border-l border-line bg-panel p-6 md:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              {detail && <StatusDot online={detail.online} revoked={revoked} />}
              <h2 className="truncate text-xl font-semibold tracking-tight">{detail?.exeName ?? 'Loading…'}</h2>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <code className="truncate font-mono text-xs text-mute">{deviceId}</code>
              <button
                onClick={copyId}
                className="focus-ring rounded p-1 text-mute hover:text-text"
                aria-label="Copy device ID"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          </div>
          <button onClick={onClose} className="focus-ring rounded-md p-1.5 text-mute hover:text-text" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {detail && (
          <>
            <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 text-sm">
              <Field label="State">
                <StateBadge state={detail.state} />
              </Field>
              <Field label="Last heartbeat">{relativeTime(detail.lastHeartbeat)}</Field>
              <Field label="Host">{detail.hostname || '—'}</Field>
              <Field label="Version">{detail.version || '—'}</Field>
              <Field label="Registered">{new Date(detail.registeredAt).toLocaleString()}</Field>
            </dl>

            <section className="mt-8">
              <h3 className="text-sm font-medium">Reported status</h3>
              {statusEntries.length ? (
                <dl className="mt-3 divide-y divide-line rounded-lg border border-line">
                  {statusEntries.map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
                      <dt className="text-mute">{key}</dt>
                      <dd className="font-mono">{String(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-3 text-sm text-mute">No status reported yet.</p>
              )}
            </section>

            <section className="mt-8">
              <h3 className="text-sm font-medium">Controls</h3>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {actions.map((a) => (
                  <button
                    key={a.type}
                    disabled={a.disabled}
                    onClick={() => onAction(a.type)}
                    className={`focus-ring inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${a.style}`}
                  >
                    <a.icon size={16} />
                    {a.label}
                  </button>
                ))}
              </div>

              {confirming && (
                <div role="alertdialog" className="mt-4 rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm">
                  <p className="font-medium">
                    {COMMAND_LABEL[confirming]} {detail.exeName}?
                  </p>
                  <p className="mt-1 text-mute">{CONSEQUENCE[confirming]}</p>
                  <div className="mt-4 flex gap-2">
                    <button
                      onClick={() => send(confirming)}
                      className="focus-ring rounded-md bg-danger px-3 py-2 font-medium text-ink"
                    >
                      Confirm {COMMAND_LABEL[confirming].toLowerCase()}
                    </button>
                    <button
                      onClick={() => setConfirming(null)}
                      className="focus-ring rounded-md border border-line px-3 py-2 text-text"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {waiting && !notice && (
                <p className="mt-3 text-sm text-accent">A command is waiting for the application to check in.</p>
              )}
              {notice && (
                <p role="status" className={`mt-3 text-sm ${notice.tone === 'ok' ? 'text-live' : 'text-danger'}`}>
                  {notice.text}
                </p>
              )}
            </section>

            <section className="mt-8 pb-6">
              <h3 className="text-sm font-medium">Recent commands</h3>
              {detail.commands.length ? (
                <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
                  {detail.commands.map((c) => (
                    <li key={c.id} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
                      <div className="min-w-0">
                        <div>{COMMAND_LABEL[c.type]}</div>
                        <div className="text-xs text-mute">
                          {relativeTime(c.issuedAt)} by {c.issuedBy}
                        </div>
                        {c.type === 'STATUS' && c.result?.status && (
                          <div className="mt-1 font-mono text-xs text-mute">
                            {String(c.result.status.execStatus ?? '')}
                          </div>
                        )}
                      </div>
                      <CommandStatusText status={c.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-mute">No commands sent yet.</p>
              )}
            </section>
          </>
        )}
      </aside>
    </div>
  );
}
