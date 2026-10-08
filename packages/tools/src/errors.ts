export const errorCodes = [
  'INVALID_INPUT',
  'UNKNOWN_ID',
  'UNKNOWN_VOCABULARY',
  'FORBIDDEN_ROLE',
  'TOOL_NOT_FOUND',
  'RATE_LIMITED',
  'CEILING_REACHED',
  'INTERNAL_ERROR',
  'UNAVAILABLE',
] as const;
export type ToolErrorCode = (typeof errorCodes)[number];
export class ToolFailure extends Error {
  constructor(public readonly code: ToolErrorCode) {
    super(code);
  }
}
export interface ToolError {
  ok: false;
  code: ToolErrorCode;
  message: string;
  retryAfterSeconds?: number;
}
export const rejected = (code: ToolErrorCode): ToolError => ({ ok: false, code, message: code });
