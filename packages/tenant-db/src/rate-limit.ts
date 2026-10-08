import { assert } from '../../core/src/index';
export interface LimitRule {
  key: string;
  max: number;
  windowSeconds: number;
}
export interface Counter {
  count: number;
  start: number;
  expiresAt: number;
}
export interface CounterTransaction {
  get(key: string): Promise<Counter | undefined>;
  put(key: string, value: Counter): Promise<void>;
}
export interface CounterStorage {
  transaction<T>(run: (transaction: CounterTransaction) => Promise<T>): Promise<T>;
}
export type LimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };
export interface RateLimitBinding {
  getByName(key: string): { consume(rules: LimitRule[]): Promise<LimitResult> };
}
export function counterStorage(state: DurableObjectState): CounterStorage {
  return {
    transaction: (run) =>
      state.storage.transaction((tx) =>
        run({
          get: (key) => tx.get<Counter>(key),
          put: (key, value) => tx.put(key, value),
        }),
      ),
  };
}
export async function consumeCounters(
  storage: CounterStorage,
  rules: LimitRule[],
  now: number,
): Promise<LimitResult> {
  assert(rules.length > 0 && rules.length <= 4, 'INVALID_LIMIT_RULES');
  assert(new Set(rules.map((r) => r.key)).size === rules.length, 'INVALID_LIMIT_RULES');
  for (const r of rules)
    assert(
      /^[a-f0-9]{64}$/.test(r.key) &&
        Number.isSafeInteger(r.max) &&
        r.max > 0 &&
        r.max <= 3000 &&
        Number.isSafeInteger(r.windowSeconds) &&
        r.windowSeconds > 0 &&
        r.windowSeconds <= 86400,
      'INVALID_LIMIT_RULES',
    );
  return storage.transaction(async (tx) => {
    const counters: { rule: LimitRule; counter: Counter }[] = [];
    let retry = 0;
    for (const rule of rules) {
      const start = Math.floor(now / (rule.windowSeconds * 1000)) * rule.windowSeconds * 1000;
      const stored = await tx.get(rule.key);
      const counter =
        stored?.start === start
          ? stored
          : { count: 0, start, expiresAt: start + rule.windowSeconds * 1000 };
      if (counter.count >= rule.max)
        retry = Math.max(retry, Math.ceil((counter.expiresAt - now) / 1000));
      counters.push({ rule, counter });
    }
    if (retry > 0) return { ok: false, retryAfterSeconds: retry };
    for (const { rule, counter } of counters)
      await tx.put(rule.key, { ...counter, count: counter.count + 1 });
    return { ok: true };
  });
}
export async function scheduleCounterCleanup(state: DurableObjectState) {
  if ((await state.storage.getAlarm()) === null)
    await state.storage.setAlarm(Date.now() + 86400000);
}
export async function cleanupCounters(state: DurableObjectState) {
  const now = Date.now(),
    counters = await state.storage.list<Counter>();
  const expired = [...counters]
    .filter(([, counter]) => counter.expiresAt <= now)
    .map(([key]) => key);
  if (expired.length) await state.storage.delete(expired);
  if (counters.size > expired.length) await state.storage.setAlarm(now + 86400000);
}
