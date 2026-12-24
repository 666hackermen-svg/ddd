import { Router } from 'express';
import { audit, query, tx } from '../db.js';
import {
  CLOCK_SKEW,
  HttpError,
  clip,
  commandBase,
  decryptSecret,
  encryptSecret,
  hmacHex,
  newId,
  nowSec,
  randomHex,
  requestBase,
  safeEqual,
  sha256Hex,
} from '../security.js';

export const agentRouter = Router();

// Only fields the dashboard displays are kept from a device's status report.
function cleanStatus(status) {
  const out = {};
  if (!status || typeof status !== 'object') return out;
  for (const key of ['execStatus', 'version', 'hostname']) {
    if (typeof status[key] === 'string') out[key] = status[key].slice(0, 64);
  }
  for (const key of ['pid', 'uptimeSec']) {
    if (Number.isFinite(status[key])) out[key] = Math.trunc(status[key]);
  }
  return out;
}

// Every device request carries an HMAC over method, path, timestamp, a single-use
// nonce and the body digest. A captured request cannot be replayed or altered.
async function deviceAuth(req, _res, next) {
  const deviceId = req.get('x-device-id') ?? '';
  const ts = req.get('x-timestamp') ?? '';
  const nonce = req.get('x-nonce') ?? '';
  const sig = req.get('x-signature') ?? '';

  if (!/^dev_[a-f0-9]{24}$/.test(deviceId) || !/^\d{10}$/.test(ts) || !/^[a-f0-9]{16,64}$/.test(nonce) || !sig) {
    throw new HttpError(401, 'bad_auth_headers');
  }
  if (Math.abs(nowSec() - Number(ts)) > CLOCK_SKEW) throw new HttpError(401, 'request_expired');

  const { rows: [device] } = await query('SELECT id, state, secret_enc FROM devices WHERE id = $1', [deviceId]);
  if (!device) throw new HttpError(401, 'unknown_device');

  const secret = decryptSecret(device.secret_enc);
  const path = req.originalUrl.split('?')[0];
  const expected = hmacHex(secret, requestBase(req.method, path, ts, nonce, req.rawBody ?? Buffer.alloc(0)));
  if (!safeEqual(expected, sig)) throw new HttpError(401, 'bad_signature');

  const { rowCount } = await query(
    'INSERT INTO request_nonces (device_id, nonce) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [deviceId, nonce],
  );
  if (rowCount !== 1) throw new HttpError(401, 'replayed_request');

  req.device = device;
  req.deviceSecret = secret;
  next();
}

// Enrollment: a single-use token exchanged for a unique device ID and secret.
agentRouter.post('/enroll', async (req, res) => {
  const body = req.body ?? {};
  const token = typeof body.enrollmentToken === 'string' ? body.enrollmentToken : '';
  const exeName = clip(body.exeName, 120);
  if (!token || !exeName) throw new HttpError(400, 'invalid_request');

  const deviceId = newId('dev');
  const secret = randomHex(32);
  try {
    await tx(async (c) => {
      await c.query(
        'INSERT INTO devices (id, exe_name, hostname, version, secret_enc) VALUES ($1, $2, $3, $4, $5)',
        [deviceId, exeName, clip(body.hostname, 120), clip(body.version, 40), encryptSecret(secret)],
      );
      const { rowCount } = await c.query(
        `UPDATE enrollment_tokens SET used_at = now(), device_id = $2
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`,
        [sha256Hex(token), deviceId],
      );
      if (rowCount !== 1) throw new HttpError(403, 'invalid_enrollment_token');
    });
  } catch (err) {
    if (err instanceof HttpError) {
      await audit({ actor: 'device', action: 'enroll.rejected', ip: req.ip, details: { exeName } });
    }
    throw err;
  }

  await audit({ actor: 'device', action: 'device.enrolled', deviceId, ip: req.ip, details: { exeName } });
  res.status(201).json({ deviceId, secret });
});

// Heartbeat: records liveness and status, expires stale commands, and returns
// pending commands, each signed with the device secret.
agentRouter.post('/heartbeat', deviceAuth, async (req, res) => {
  const deviceId = req.device.id;
  const status = cleanStatus(req.body?.status);

  await query('UPDATE devices SET last_heartbeat = now(), exec_status = $2 WHERE id = $1', [deviceId, status]);
  await query(
    `UPDATE commands SET status = 'expired'
     WHERE device_id = $1 AND status IN ('pending', 'delivered') AND expires_at < now()`,
    [deviceId],
  );

  const { rows } = await query(
    `UPDATE commands SET status = 'delivered', delivered_at = COALESCE(delivered_at, now())
     WHERE device_id = $1 AND status IN ('pending', 'delivered') AND expires_at >= now()
     RETURNING id, type,
       EXTRACT(EPOCH FROM issued_at)::bigint AS issued,
       EXTRACT(EPOCH FROM expires_at)::bigint AS expires`,
    [deviceId],
  );

  const commands = rows
    .sort((a, b) => Number(a.issued) - Number(b.issued))
    .map((r) => {
      const cmd = { id: r.id, type: r.type, issuedAt: Number(r.issued), expiresAt: Number(r.expires) };
      return { ...cmd, signature: hmacHex(req.deviceSecret, commandBase(cmd, deviceId)) };
    });

  res.json({ serverTime: nowSec(), state: req.device.state, commands });
});

// Acknowledgement: the agent reports the outcome of a command it has handled.
agentRouter.post('/commands/:id/ack', deviceAuth, async (req, res) => {
  const commandId = req.params.id;
  if (!/^cmd_[a-f0-9]{24}$/.test(commandId)) throw new HttpError(400, 'invalid_command_id');

  const body = req.body ?? {};
  const result = ['applied', 'noop', 'rejected', 'failed'].includes(body.result) ? body.result : 'failed';
  const note = clip(body.note, 240);
  const status = cleanStatus(body.status);

  const { rowCount } = await query(
    `UPDATE commands SET status = $3, acked_at = now(), result = $4
     WHERE id = $1 AND device_id = $2 AND status IN ('pending', 'delivered')`,
    [commandId, req.device.id, result === 'rejected' ? 'rejected' : 'acked', { result, note, status }],
  );
  if (Object.keys(status).length) {
    await query('UPDATE devices SET exec_status = $2 WHERE id = $1', [req.device.id, status]);
  }
  if (rowCount === 1) {
    await audit({
      actor: 'device',
      action: result === 'rejected' ? 'command.rejected' : 'command.acked',
      deviceId: req.device.id,
      ip: req.ip,
      details: { commandId, result, note },
    });
  }
  res.json({ ok: true, duplicate: rowCount !== 1 });
});
