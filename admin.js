import crypto from 'node:crypto';
import { Router } from 'express';
import { audit, query, tx } from '../db.js';
import { COMMAND_TTL, HttpError, ONLINE_SECONDS, newId, requireAdmin, sha256Hex } from '../security.js';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const TYPES = Object.keys(COMMAND_TTL);
const ONLINE = 'last_heartbeat > now() - make_interval(secs => $1)';

const toDevice = (r) => ({
  id: r.id,
  exeName: r.exe_name,
  hostname: r.hostname,
  version: r.version,
  state: r.state,
  online: Boolean(r.online),
  lastHeartbeat: r.last_heartbeat,
  registeredAt: r.registered_at,
  execStatus: r.exec_status ?? {},
});

const toCommand = (r) => ({
  id: r.id,
  type: r.type,
  status: r.status,
  issuedBy: r.issued_by,
  issuedAt: r.issued_at,
  expiresAt: r.expires_at,
  deliveredAt: r.delivered_at ?? null,
  ackedAt: r.acked_at ?? null,
  result: r.result ?? null,
});

// Devices with search and filters. Summary counts ignore the filters.
adminRouter.get('/devices', async (req, res) => {
  const search = String(req.query.q ?? '').trim().slice(0, 100).replace(/[\\%_]/g, (c) => `\\${c}`);
  const online = ['online', 'offline'].includes(req.query.online) ? req.query.online : 'all';
  const state = ['active', 'revoked'].includes(req.query.state) ? req.query.state : 'all';

  const [list, summary] = await Promise.all([
    query(
      `SELECT d.*, (${ONLINE}) AS online FROM devices d
       WHERE (d.id ILIKE $2 OR d.exe_name ILIKE $2 OR d.hostname ILIKE $2)
         AND ($3 = 'all'
              OR ($3 = 'online' AND ${ONLINE})
              OR ($3 = 'offline' AND NOT COALESCE(${ONLINE}, false)))
         AND ($4 = 'all' OR d.state = $4)
       ORDER BY d.last_heartbeat DESC NULLS LAST, d.registered_at DESC
       LIMIT 500`,
      [ONLINE_SECONDS, `%${search}%`, online, state],
    ),
    query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE ${ONLINE})::int AS online,
              count(*) FILTER (WHERE state = 'revoked')::int AS revoked
       FROM devices`,
      [ONLINE_SECONDS],
    ),
  ]);

  res.json({ summary: summary.rows[0], devices: list.rows.map(toDevice) });
});

adminRouter.get('/devices/:id', async (req, res) => {
  const { rows: [device] } = await query(
    `SELECT d.*, (${ONLINE}) AS online FROM devices d WHERE d.id = $2`,
    [ONLINE_SECONDS, req.params.id],
  );
  if (!device) throw new HttpError(404, 'device_not_found');

  const { rows } = await query(
    'SELECT * FROM commands WHERE device_id = $1 ORDER BY issued_at DESC LIMIT 25',
    [device.id],
  );
  res.json({ ...toDevice(device), commands: rows.map(toCommand) });
});

// Queue a command. REVOKE and REACTIVATE also change the device state.
// REACTIVATE is always allowed so an admin can re-issue it if the agent missed the first one.
adminRouter.post('/devices/:id/commands', async (req, res) => {
  const type = req.body?.type;
  if (!TYPES.includes(type)) throw new HttpError(400, 'invalid_command_type');
  const deviceId = req.params.id;

  const row = await tx(async (c) => {
    const { rows: [device] } = await c.query('SELECT id, state FROM devices WHERE id = $1 FOR UPDATE', [deviceId]);
    if (!device) throw new HttpError(404, 'device_not_found');
    if (type === 'REVOKE' && device.state === 'revoked') throw new HttpError(409, 'already_revoked');

    if (type === 'REVOKE') await c.query(`UPDATE devices SET state = 'revoked' WHERE id = $1`, [deviceId]);
    if (type === 'REACTIVATE') await c.query(`UPDATE devices SET state = 'active' WHERE id = $1`, [deviceId]);

    const { rows: [inserted] } = await c.query(
      `INSERT INTO commands (id, device_id, type, issued_by, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(secs => $5))
       RETURNING id, type, status, issued_by, issued_at, expires_at, delivered_at, acked_at, result`,
      [newId('cmd'), deviceId, type, req.actor, COMMAND_TTL[type]],
    );
    return inserted;
  });

  await audit({
    actor: req.actor,
    action: `command.${type.toLowerCase()}`,
    deviceId,
    ip: req.ip,
    details: { commandId: row.id },
  });
  res.status(201).json(toCommand(row));
});

adminRouter.post('/enrollment-tokens', async (req, res) => {
  const label = String(req.body?.label ?? '').trim().slice(0, 80);
  const hours = Math.min(Math.max(Number(req.body?.ttlHours) || 24, 1), 168);
  const token = `rce_${crypto.randomBytes(32).toString('base64url')}`;

  const { rows: [row] } = await query(
    `INSERT INTO enrollment_tokens (token_hash, label, expires_at)
     VALUES ($1, $2, now() + make_interval(hours => $3))
     RETURNING expires_at`,
    [sha256Hex(token), label, hours],
  );
  await audit({ actor: req.actor, action: 'enrollment.token_created', ip: req.ip, details: { label, hours } });
  res.status(201).json({ token, expiresAt: row.expires_at });
});

adminRouter.get('/audit', async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
  const { rows } = await query(
    `SELECT id, occurred_at, actor, action, device_id, ip, details
     FROM audit_logs ORDER BY occurred_at DESC, id DESC LIMIT $1`,
    [limit],
  );
  res.json({
    entries: rows.map((r) => ({
      id: Number(r.id),
      at: r.occurred_at,
      actor: r.actor,
      action: r.action,
      deviceId: r.device_id,
      ip: r.ip,
      details: r.details,
    })),
  });
});
