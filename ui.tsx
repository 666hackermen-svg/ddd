import { Radio } from 'lucide-react';
import type { CommandStatus, CommandType, DeviceState } from '../types';

export const COMMAND_LABEL: Record<CommandType, string> = {
  TERMINATE: 'Terminate',
  REVOKE: 'Revoke',
  REACTIVATE: 'Reactivate',
  STATUS: 'Status check',
};

const COMMAND_STATUS: Record<CommandStatus, { label: string; tone: string }> = {
  pending: { label: 'Queued', tone: 'text-accent' },
  delivered: { label: 'Delivered', tone: 'text-accent' },
  acked: { label: 'Confirmed', tone: 'text-live' },
  rejected: { label: 'Rejected', tone: 'text-danger' },
  expired: { label: 'Expired', tone: 'text-mute' },
};

export function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-accent/15 text-accent ring-1 ring-accent/25">
        <Radio size={18} />
      </div>
      <div>
        <div className="text-[15px] font-semibold tracking-tight">Tether</div>
        <div className="text-xs text-mute">Remote control</div>
      </div>
    </div>
  );
}

export function CommandStatusText({ status }: { status: CommandStatus }) {
  const s = COMMAND_STATUS[status];
  return <span className={`text-xs ${s.tone}`}>{s.label}</span>;
}

export function relativeTime(iso: string | null): string {
  if (!iso) return 'Never';
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 5) return 'Just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function StatusDot({ online, revoked }: { online: boolean; revoked: boolean }) {
  if (revoked) return <span className="h-2 w-2 rounded-full bg-danger" aria-hidden="true" />;
  return (
    <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
      {online && <span className="absolute inset-0 rounded-full bg-live animate-pulseRing" />}
      <span className={`relative h-2.5 w-2.5 rounded-full ${online ? 'bg-live' : 'bg-mute/40'}`} />
    </span>
  );
}

export function StateBadge({ state }: { state: DeviceState }) {
  return state === 'revoked' ? (
    <span className="inline-flex items-center rounded-md border border-danger/30 bg-danger/10 px-2 py-0.5 text-xs text-danger">
      Revoked
    </span>
  ) : (
    <span className="inline-flex items-center rounded-md border border-line px-2 py-0.5 text-xs text-mute">
      Active
    </span>
  );
}
