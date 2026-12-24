import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { migrate, startMaintenance } from './db.js';
import { adminRouter } from './routes/admin.js';
import { agentRouter } from './routes/agent.js';
import { HttpError } from './security.js';

if ((process.env.ADMIN_API_KEY ?? '').length < 32) {
  console.error('ADMIN_API_KEY must be at least 32 characters. Generate one with: openssl rand -hex 32');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
app.use(
  express.json({
    limit: '32kb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

const limiter = (limit) => rateLimit({ windowMs: 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false });
app.use('/api/v1/agent', limiter(120), agentRouter);
app.use('/api/v1/admin', limiter(600), adminRouter);
app.get('/healthz', (_req, res) => res.json({ ok: true }));

const dist = process.env.DASHBOARD_DIST ? path.resolve(process.env.DASHBOARD_DIST) : null;
if (dist && existsSync(dist)) {
  app.use(express.static(dist));
  app.use((req, res, next) =>
    req.method === 'GET' && !req.path.startsWith('/api/')
      ? res.sendFile(path.join(dist, 'index.html'))
      : next(),
  );
}

app.use((_req, res) => res.status(404).json({ error: 'not_found' }));

app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.code });
  if (err.status && err.status < 500) return res.status(err.status).json({ error: 'bad_request' });
  console.error(err);
  res.status(500).json({ error: 'internal_error' });
});

await migrate();
startMaintenance();
const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`Control server listening on port ${port}`));
