import {
  consumeCounters,
  type Counter,
  type CounterStorage,
  type LimitRule,
} from '../../tenant-db/src/rate-limit';
export function syntheticRateLimiter() {
  const stores = new Map<string, Map<string, Counter>>();
  let now = Date.now(),
    serial = Promise.resolve();
  const binding = {
    getByName(name: string) {
      return {
        consume(rules: LimitRule[]) {
          let counters = stores.get(name);
          if (!counters) {
            counters = new Map();
            stores.set(name, counters);
          }
          const map = counters;
          const storage: CounterStorage = {
            transaction(run) {
              const task = serial.then(async () => {
                const staged = new Map(map);
                const result = await run({
                  get: async (key) => staged.get(key),
                  put: async (key, value) => {
                    staged.set(key, value);
                  },
                });
                map.clear();
                for (const [key, value] of staged) map.set(key, value);
                return result;
              });
              serial = task.then(
                () => {},
                () => {},
              );
              return task;
            },
          };
          return consumeCounters(storage, rules, now);
        },
      };
    },
  };
  return {
    binding,
    stores,
    advance(ms: number) {
      now += ms;
    },
  };
}
