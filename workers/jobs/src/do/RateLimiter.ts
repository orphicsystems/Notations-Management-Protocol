import { DurableObject } from 'cloudflare:workers';
import {
  consumeCounters,
  counterStorage,
  scheduleCounterCleanup,
  cleanupCounters,
  type LimitRule,
} from '../../../../packages/tenant-db/src/rate-limit';
export class RateLimiter extends DurableObject {
  async consume(rules: LimitRule[]) {
    const result = await consumeCounters(counterStorage(this.ctx), rules, Date.now());
    await scheduleCounterCleanup(this.ctx);
    return result;
  }
  async alarm() {
    await cleanupCounters(this.ctx);
  }
}
