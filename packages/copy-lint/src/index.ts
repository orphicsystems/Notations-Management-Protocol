import { AppError } from '../../core/src/index';
const rules = [
  [
    'banned_word',
    /\b(certif\w*|calibrat\w*|traceab\w*|accredit\w*|complian\w*|tamper[- ]proof|anonymi[sz]\w*)\b/gi,
  ],
  [
    'banned_word',
    /(?:^|[^\p{L}])(certifi[ée]\p{L}*|étalonn\p{L}*|traçab\p{L}*|accrédit\p{L}*|conforme\p{L}*|inviolable\p{L}*|anonymis\p{L}*)/giu,
  ],
  [
    'banned_name',
    /Hushline\s+Management\s+Systems|\bInc\.|edge feed|managed operating system|industrial[- ]grade|compliance surcharge/gi,
  ],
  ['price', /[$€£]\s?\d|\d+\s?(USD|CAD|EUR)\b/gi],
  ['promise', /guaranteed results|you will earn|double your/gi],
  ['advice', /you should (buy|sell)|investment recommendation/gi],
] as const;
export interface CopyFinding {
  rule: string;
  match: string;
  index: number;
}
export function lintCopy(text: string): CopyFinding[] {
  return rules.flatMap(([rule, re]) =>
    [...text.matchAll(new RegExp(re))].map((m) => ({ rule, match: m[0], index: m.index })),
  );
}
export function assertCleanCopy(text: string) {
  if (lintCopy(text).length) throw new AppError('COPY_LINT_FAILED', 422);
}
