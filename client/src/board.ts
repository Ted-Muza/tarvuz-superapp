import { api, ApiError } from '@/go/lib/api';
import { shortDate } from './l';

/** The town board (classifieds + news) of the Tarvuz Go backend: /board. */
export type BoardKind = 'LISTING' | 'NEWS';

export type BoardPost = {
  id: string;
  kind: BoardKind;
  category: string;
  title: string;
  body: string;
  price: string | null;
  photos: string[];
  publishedAt: string | null;
  authorName: string | null;
  authorKey: string | null;
  phone: string | null;
};

export type MyBoardPost = {
  id: string;
  kind: BoardKind;
  status: 'PENDING' | 'PUBLISHED' | 'REJECTED' | 'CLOSED';
  category: string;
  title: string;
  price: string | null;
  photos: string[];
  rejectReason: string | null;
  createdAt: string;
};

type Two = [uz: string, ru: string];

export const CATEGORIES: Record<BoardKind, [key: string, ...Two][]> = {
  LISTING: [
    ['auto', 'Avto', 'Авто'],
    ['realty', 'Uy-joy', 'Недвижимость'],
    ['tech', 'Texnika', 'Техника'],
    ['home', 'Uy uchun', 'Для дома'],
    ['jobs', 'Ish', 'Работа'],
    ['animals', 'Chorva', 'Животные'],
    ['services', 'Xizmatlar', 'Услуги'],
    ['other', 'Boshqa', 'Другое'],
  ],
  NEWS: [
    ['roads', 'Yo‘llar', 'Дороги'],
    ['utilities', 'Svet va gaz', 'Свет и газ'],
    ['events', 'Tadbirlar', 'События'],
    ['lost_found', 'Topildi-yo‘qoldi', 'Потеряно-найдено'],
    ['weather', 'Ob-havo', 'Погода'],
    ['other', 'Boshqa', 'Другое'],
  ],
};

export function categoryName(kind: BoardKind, key: string, ru: boolean): string {
  const c = CATEGORIES[kind].find((x) => x[0] === key);
  return c ? c[ru ? 2 : 1] : key;
}

export const kindTitle = (kind: BoardKind, ru: boolean) => (kind === 'NEWS' ? (ru ? 'Новости города' : 'Shahar yangiliklari') : ru ? 'Объявления' : 'E’lonlar');

export const kindFromParam = (raw: string | undefined): BoardKind => (raw === 'NEWS' ? 'NEWS' : 'LISTING');

export const boardApi = {
  feed: (kind: BoardKind, opts: { category?: string; cityId?: string; before?: string } = {}) => {
    const q = [`kind=${kind}`];
    if (opts.category) q.push(`category=${encodeURIComponent(opts.category)}`);
    if (opts.cityId) q.push(`cityId=${encodeURIComponent(opts.cityId)}`);
    if (opts.before) q.push(`before=${encodeURIComponent(opts.before)}`);
    return api.get<{ items: BoardPost[]; hasMore: boolean }>(`/board?${q.join('&')}`);
  },
  one: (id: string) => api.get<BoardPost>(`/board/${id}`),
  mine: () => api.get<MyBoardPost[]>('/board/mine'),
  blocks: () => api.get<{ authorKeys: string[] }>('/board/blocks'),
  create: (body: { kind: BoardKind; category: string; title: string; body: string; price?: number; photos: string[]; showPhone: boolean; cityId?: string }) =>
    api.post<{ id: string; status: string }>('/board', body),
  upload: (uri: string, type: string) => api.uploadFile<{ imageUrl: string }>('/board/upload', { uri, name: `photo.${type === 'image/png' ? 'png' : 'jpg'}`, type }),
  close: (id: string) => api.post<{ ok: boolean }>(`/board/${id}/close`),
  remove: (id: string) => api.delete<{ ok: boolean }>(`/board/${id}`),
  report: (id: string, reason: string) => api.post<{ ok: boolean }>(`/board/${id}/report`, { reason }),
  blockAuthor: (id: string) => api.post<{ authorKey: string }>(`/board/${id}/block-author`),
};

/** The server this app talks to does not have the board yet (it ships with a later server release). */
export const boardMissing = (e: unknown) => e instanceof ApiError && e.status === 404;

export const priceText = (price: string | null, ru: boolean) => (price == null ? (ru ? 'Договорная' : 'Kelishilgan') : `${Math.round(Number(price)).toLocaleString('ru-RU')} so‘m`);

export const dateText = (iso: string | null, ru: boolean) => shortDate(iso, ru);
