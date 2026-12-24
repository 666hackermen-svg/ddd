export type DeviceState = 'active' | 'revoked';
export type CommandType = 'TERMINATE' | 'REVOKE' | 'REACTIVATE' | 'STATUS';
export type CommandStatus = 'pending' | 'delivered' | 'acked' | 'rejected' | 'expired';

export interface Device {
  id: string;
  exeName: string;
  hostname: string;
  version: string;
  state: DeviceState;
  online: boolean;
  lastHeartbeat: string | null;
  registeredAt: string;
  execStatus: Record<string, unknown>;
}

export interface Command {
  id: string;
  type: CommandType;
  status: CommandStatus;
  issuedBy: string;
  issuedAt: string;
  expiresAt: string;
  deliveredAt: string | null;
  ackedAt: string | null;
  result: { result?: string; note?: string; status?: Record<string, unknown> } | null;
}

export interface DeviceDetail extends Device {
  commands: Command[];
}

export interface Summary {
  total: number;
  online: number;
  revoked: number;
}

export interface AuditEntry {
  id: number;
  at: string;
  actor: string;
  action: string;
  deviceId: string | null;
  ip: string | null;
  details: Record<string, unknown>;
}
