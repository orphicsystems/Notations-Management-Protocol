import { monotonicFactory } from 'ulid';
const ulid = monotonicFactory();
export function newId(prefix: string): string {
  return `${prefix}_${ulid()}`;
}
export function parseId(prefix: string, raw: string): string {
  if (!new RegExp(`^${prefix}_[0-9A-HJKMNP-TV-Z]{26}$`).test(raw))
    throw new AppError('INVALID_ID', 400);
  return raw;
}
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly status = 400,
    message = code,
  ) {
    super(message);
  }
}
export function assert(condition: unknown, code: string, status = 400): asserts condition {
  if (!condition) throw new AppError(code, status);
}
export const nowIso = () => new Date().toISOString();
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .sort(([a], [b]) => a.localeCompare(b))
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
    .join(',')}}`;
}
export async function sha256(value: string | Uint8Array): Promise<string> {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)))]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
}
export function randomToken(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}
export function money(amount_minor: number, currency: string) {
  assert(Number.isSafeInteger(amount_minor), 'INVALID_MONEY');
  assert(/^[A-Z]{3}$/.test(currency), 'INVALID_CURRENCY');
  return { amount_minor, currency };
}
export function decimalToMinor(value: string, digits = 2): number {
  assert(Number.isInteger(digits) && digits >= 0 && digits <= 4, 'INVALID_MONEY');
  assert(new RegExp(`^-?\\d+(?:\\.\\d{1,${Math.max(digits, 1)}})?$`).test(value), 'INVALID_MONEY');
  const [whole = '', fraction = ''] = value.replace('-', '').split('.');
  assert(fraction.length <= digits, 'INVALID_MONEY');
  const result =
    Number(BigInt(whole) * 10n ** BigInt(digits) + BigInt(fraction.padEnd(digits, '0') || '0')) *
    (value.startsWith('-') ? -1 : 1);
  assert(Number.isSafeInteger(result), 'INVALID_MONEY');
  return result;
}
const logKeys = new Set([
  'request_id',
  'route',
  'tenant_key',
  'job_id',
  'status',
  'duration_ms',
  'code',
]);
export function redactLog(fields: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(fields).filter(
      ([k, v]) => logKeys.has(k) && (typeof v === 'number' || typeof v === 'string'),
    ),
  );
}
export function escapeHtml(text: string) {
  return text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? '',
  );
}
