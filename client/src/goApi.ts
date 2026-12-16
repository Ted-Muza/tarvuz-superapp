import { GO_API_URL } from './config';
import { requestJson } from './http';

/** +998XXXXXXXXX, the same form the Tarvuz Go app sends. */
export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 9) return `+998${digits}`;
  return `+${digits}`;
}

export type ClientProfile = { id: string; name?: string | null; phone: string };

export const goApi = {
  requestOtp: (phone: string) =>
    requestJson<{ sent: boolean }>(GO_API_URL, '/auth/client/otp/request', {
      method: 'POST',
      body: { phone: normalizePhone(phone) },
    }),

  verifyOtp: (phone: string, code: string, name?: string) =>
    requestJson<{ accessToken: string; client: ClientProfile }>(GO_API_URL, '/auth/client/otp/verify', {
      method: 'POST',
      body: { phone: normalizePhone(phone), code: code.trim(), ...(name ? { name } : {}) },
    }),

  me: (token: string) => requestJson<ClientProfile>(GO_API_URL, '/clients/me', { token }),

  updateName: (token: string, name: string) =>
    requestJson<ClientProfile>(GO_API_URL, '/clients/me', { method: 'PATCH', body: { name }, token }),
};
