import { AppError } from '../../core/src/index';
import type { DataClass } from '../../schema/src/enums';
import type { Env } from '../../tenant-db/src/index';
export const MODEL_MODE = 'off' as const;
export interface ModelRequest {
  purpose: 'brief_summary' | 'draft_assist';
  inputs: { text: string; dataClass: DataClass }[];
  tenantId?: string;
}
export async function callModel(_env?: Env, _request?: ModelRequest): Promise<never> {
  // No provider imports, transport, model switch or external-data exception.
  // Client MCP authorization is a separate future surface and cannot change this gate.
  throw new AppError('MODEL_DISABLED', 409);
}
