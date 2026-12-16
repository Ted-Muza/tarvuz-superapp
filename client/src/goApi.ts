import { GO_API_ORIGIN, GO_API_URL, GO_SITE_URL } from './config';
import { requestJson } from './http';

/** +998XXXXXXXXX, the same form the Tarvuz Go app sends. */
export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 9) return `+998${digits}`;
  return `+${digits}`;
}

export type ClientProfile = { id: string; name?: string | null; phone: string };

export type Partner = {
  id: string;
  name: string;
  type: 'RESTAURANT' | 'CAFE' | 'STORE' | 'OTHER';
  logoUrl?: string | null;
  coverUrl?: string | null;
  description?: string | null;
  comingSoon?: boolean;
  avgRating?: number | null;
  etaMinMinutes?: number | null;
  etaMaxMinutes?: number | null;
};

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

  partners: (type?: Partner['type']) =>
    requestJson<Partner[]>(GO_API_URL, `/partners${type ? `?type=${type}` : ''}`),
};

export function goAssetUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (/^(https?:)?\/\//.test(url)) return url;
  return `${GO_API_ORIGIN}${url.startsWith('/') ? url : `/${url}`}`;
}

/** Stage 1: a partner's menu and checkout open on the Tarvuz Go website. Native screens come next. */
export function partnerPageUrl(partnerId: string): string {
  return `${GO_SITE_URL}/partners/${encodeURIComponent(partnerId)}`;
}
