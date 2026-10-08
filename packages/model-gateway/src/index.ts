import { AppError } from '../../core/src/index';
export const MODEL_MODE = 'off' as const;
export async function callModel(): Promise<never> {
  throw new AppError('MODEL_DISABLED', 409);
}
