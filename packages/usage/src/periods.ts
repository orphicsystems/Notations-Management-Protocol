// Locate the first instant of a calendar month in an IANA zone, including midnight DST transitions.
export function usagePeriod(timeZone: string, at = Date.now()) {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' });
  const key = (epoch: number) => {
    const parts = format.formatToParts(epoch);
    return (
      parts.find((p) => p.type === 'year')!.value +
      '-' +
      parts.find((p) => p.type === 'month')!.value
    );
  };
  const period = key(at),
    [year, month] = period.split('-').map(Number);
  const boundary = (y: number, m: number) => {
    const date = new Date(Date.UTC(y, m - 1, 1)),
      target = date.toISOString().slice(0, 7);
    let lo = date.getTime() - 36 * 3600000,
      hi = date.getTime() + 36 * 3600000;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (key(mid) < target) lo = mid + 1;
      else hi = mid;
    }
    return new Date(lo).toISOString();
  };
  return { period, from: boundary(year!, month!), to: boundary(year!, month! + 1) };
}
