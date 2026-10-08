import { Hono } from 'hono';
import type { BaseEnv } from './env';
const app = new Hono<{ Bindings: BaseEnv }>();
app.get('/health', (c) => c.json({ ok: true, worker: 'jobs', version: '0.1.0' }));
export default app;
export { RateLimiter } from './do/RateLimiter';
