/**
 * WhatsApp Integration Provider Interface
 * FieldOps IT Inventory - Single Consolidated WhatsApp Gateway Module
 */

export type { WaPhoneFormat } from '../../utils/phoneUtils';

export type WaWebhookAuthMode = 'bearer' | 'raw' | 'x-api-key' | 'none';

export interface SendMessageOptions {
  typing?: boolean;
  typingDurationSeconds?: number;
  typingWpm?: number;
  isOtp?: boolean;
}

export interface SendResult {
  success: boolean;
  details: string;
  httpStatus?: number;
  usedNativeTyping?: boolean;
  isConfigError?: boolean;
}

export interface WhatsAppProvider {
  sendMessage(to: string, text: string, options?: SendMessageOptions): Promise<SendResult>;
}
