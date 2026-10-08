import { env } from 'cloudflare:workers';
import { it, expect } from 'vitest';
import type { RateLimiter } from '../../jobs/src/do/RateLimiter';
it('durable limiter admits exactly the configured number under concurrent RPC calls', async () => {
  const binding = (env as unknown as { RATE_LIMITER: DurableObjectNamespace<RateLimiter> })
    .RATE_LIMITER;
  const stub = binding.getByName(crypto.randomUUID());
  const rules = [{ key: 'a'.repeat(64), max: 60, windowSeconds: 86400 }];
  const results = await Promise.all(Array.from({ length: 100 }, () => stub.consume(rules)));
  expect(results.filter((r) => r.ok)).toHaveLength(60);
  expect(results.filter((r) => !r.ok)).toHaveLength(40);
});
it('durable limiter namespaces do not share counters', async () => {
  const binding = (env as unknown as { RATE_LIMITER: DurableObjectNamespace<RateLimiter> })
    .RATE_LIMITER;
  const rules = [{ key: 'b'.repeat(64), max: 1, windowSeconds: 86400 }];
  const a = binding.getByName(crypto.randomUUID()),
    b = binding.getByName(crypto.randomUUID());
  expect(await a.consume(rules)).toEqual({ ok: true });
  expect(await a.consume(rules)).toMatchObject({ ok: false });
  expect(await b.consume(rules)).toEqual({ ok: true });
});
