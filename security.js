import crypto from 'node:crypto';

export class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const MASTER_KEY = Buffer.from(process.env.MASTER_KEY ?? '', 'base64');
if (MASTER_KEY.length !== 32) {
  throw new Error('MASTER_KEY must be 32 random bytes, base64 encoded (openssl rand -base64 32)');
}

// Lifetime of each command. A command that is not acknowledged in time expires.
export const COMMAND_TTL = { TERMINATE: 120, STATUS: 120, REVOKE: 300, REACTIVATE: 86_400 };
export const ONLINE_SECONDS = Number(process.env.ONLINE_WINDOW_SECONDS ?? 90);
export const CLOCK_SKEW = Number(process.env.CLOCK_SKEW_SECONDS ?? 60);

export const nowSec = () => Math.floor(Date.now() / 1000);
export const sha256Hex = (data) => crypto.createHash('sha256').update(data).digest('hex');
export const hmacHex = (key, data) => crypto.createHmac('sha256', key).update(data).digest('hex');
export const randomHex = (bytes = 16) => crypto.randomBytes(bytes).toString('hex');
export const newId = (prefix) => `${prefix}_${randomHex(12)}`;
export const clip = (value, max) => String(value ?? '').trim().slice(0, max);

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// AES-256-GCM encryption of per-device secrets at rest.
export function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', MASTER_KEY, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
}

export function decryptSecret(blob) {
  const [iv, tag, data] = blob.split('.').map((part) => Buffer.from(part, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', MASTER_KEY, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

// Canonical strings. The C++ agent builds the same bytes.
export const requestBase = (method, path, ts, nonce, rawBody) =>
  [method.toUpperCase(), path, ts, nonce, sha256Hex(rawBody)].join('\n');

export const commandBase = (cmd, deviceId) =>
  ['CMD', cmd.id, deviceId, cmd.type, cmd.issuedAt, cmd.expiresAt].join('\n');

export function requireAdmin(req, _res, next) {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const expected = process.env.ADMIN_API_KEY ?? '';
  if (!expected || !token || !safeEqual(sha256Hex(token), sha256Hex(expected))) {
    console.warn(`[auth] rejected admin request from ${req.ip}`);
    return next(new HttpError(401, 'unauthorized'));
  }
  req.actor = process.env.ADMIN_NAME || 'admin';
  next();
}
