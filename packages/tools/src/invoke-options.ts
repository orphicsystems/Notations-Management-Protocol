import type { ToolChannel } from '../../schema/src/enums';
export interface InvokeOptions {
  channel: ToolChannel;
  grantId?: string;
  requestId?: string;
}
