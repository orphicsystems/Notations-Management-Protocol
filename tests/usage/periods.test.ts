import { it, expect } from 'vitest';
import { usagePeriod } from '../../packages/usage/src/periods';
it('a zone with a skipped midnight still begins the month at its first valid instant', () => {
  // Cairo moves from 23:59:59 to 01:00 at the August 2014 month boundary.
  const range = usagePeriod('Africa/Cairo', Date.parse('2014-08-15T00:00:00Z'));
  expect(range.period).toBe('2014-08');
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
  });
  expect(formatter.format(Date.parse(range.from))).toContain('08');
  expect(formatter.format(Date.parse(range.from) - 1)).toContain('07');
});
