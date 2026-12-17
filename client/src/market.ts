import { api } from '@/go/lib/api';

/** The services market of the Tarvuz Go backend (/market): masters, freight, machinery, intercity trips. */
export type JobKind = 'USTA' | 'YUK';
export type ListingKind = 'TEXNIKA' | 'TRIP';
export type ExecKind = JobKind | ListingKind;

type Two = [uz: string, ru: string];
export const KIND_NAMES: Record<ExecKind, Two> = {
  USTA: ['Usta', 'Мастер'],
  YUK: ['Yuk tashish', 'Грузовые'],
  TEXNIKA: ['Maxsus texnika', 'Спецтехника'],
  TRIP: ['Shaharlararo', 'Межгород'],
};

export const CATEGORY_NAMES: Record<string, Two> = {
  plumber: ['Santexnik', 'Сантехник'],
  electrician: ['Elektrik', 'Электрик'],
  appliances: ['Maishiy texnika', 'Бытовая техника'],
  repair: ['Ta’mirlash', 'Ремонт'],
  cleaning: ['Tozalash', 'Уборка'],
  other: ['Boshqa', 'Другое'],
  damas: ['Damas', 'Дамас'],
  labo: ['Labo', 'Лабо'],
  isuzu: ['Isuzu', 'Исузу'],
  tow: ['Evakuator', 'Эвакуатор'],
  loaders: ['Yukchilar', 'Грузчики'],
  excavator: ['Ekskavator', 'Экскаватор'],
  crane: ['Avtokran', 'Автокран'],
  dump_truck: ['Samosval', 'Самосвал'],
  tractor: ['Traktor', 'Трактор'],
  trip: ['Safar', 'Поездка'],
};

export const CATEGORIES: Record<ExecKind, string[]> = {
  USTA: ['plumber', 'electrician', 'appliances', 'repair', 'cleaning', 'other'],
  YUK: ['damas', 'labo', 'isuzu', 'tow', 'loaders'],
  TEXNIKA: ['excavator', 'crane', 'dump_truck', 'tractor', 'other'],
  TRIP: ['trip'],
};

export const cat = (key: string, ru: boolean) => CATEGORY_NAMES[key]?.[ru ? 1 : 0] ?? key;
export const kindName = (kind: string, ru: boolean) => KIND_NAMES[kind as ExecKind]?.[ru ? 1 : 0] ?? kind;
export const sum = (v: string | number | null | undefined) => (v == null ? '' : `${Math.round(Number(v)).toLocaleString('ru-RU')} so‘m`);

export type Executor = { id: string; name: string; about?: string | null; vehicle?: string | null; rating: number | null; ratingCount: number; phone?: string | null };

export type JobStatus = 'OPEN' | 'ASSIGNED' | 'DONE' | 'CANCELLED' | 'EXPIRED';
export type Job = {
  id: string;
  kind: JobKind;
  category: string;
  description: string;
  photos: string[];
  address: string;
  toAddress: string | null;
  loaders: number;
  scheduledAt: string | null;
  price: string | null;
  status: JobStatus;
  rating: number | null;
  createdAt: string;
  offerCount?: number;
  myOffer?: string | null;
};
export type JobDetail = Job & {
  role: 'client' | 'executor';
  offers: { id: string; price: string; note: string | null; executor: Executor | null }[];
  executor: Executor | null;
  client: { name: string | null; phone: string | null } | null;
};

export type Listing = {
  id: string;
  kind: ListingKind;
  category: string;
  title: string;
  description: string | null;
  photos: string[];
  price: string;
  minHours: number;
  fromPlace: string | null;
  toPlace: string | null;
  departAt: string | null;
  seats: number;
  seatsLeft: number;
  status: 'ACTIVE' | 'CLOSED';
  executor: Executor | null;
};

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED' | 'DONE';
export type Booking = { id: string; startAt: string | null; hours: number | null; seats: number | null; pickup: string | null; note: string | null; total: string; status: BookingStatus; rating: number | null; createdAt: string };
export type MyBooking = Booking & { listing: Listing; executor: Executor | null };
export type OwnListing = Listing & { bookings: (Booking & { client: { name: string | null; phone: string | null } | null })[] };

export type Profile = { id: string; name: string; about: string | null; vehicle: string | null; kinds: ExecKind[]; categories: string[]; status: 'PENDING' | 'APPROVED' | 'BLOCKED'; rejectReason: string | null; ratingSum: number; ratingCount: number };

export const marketApi = {
  // client
  createJob: (body: Record<string, unknown>) => api.post<{ id: string; price: string | null }>('/market/jobs', body),
  myJobs: () => api.get<Job[]>('/market/jobs/mine'),
  job: (id: string) => api.get<JobDetail>(`/market/jobs/${id}`),
  choose: (id: string, offerId: string) => api.post(`/market/jobs/${id}/choose`, { offerId }),
  cancelJob: (id: string) => api.post(`/market/jobs/${id}/cancel`),
  finishJob: (id: string) => api.post(`/market/jobs/${id}/done`),
  rateJob: (id: string, rating: number) => api.post(`/market/jobs/${id}/rate`, { rating }),
  quote: (q: { category: string; cityId?: string; fromLat: number; fromLng: number; toLat: number; toLng: number; loaders: number }) =>
    api.get<{ price: number | null }>(
      `/market/quote?category=${q.category}&fromLat=${q.fromLat}&fromLng=${q.fromLng}&toLat=${q.toLat}&toLng=${q.toLng}&loaders=${q.loaders}${q.cityId ? `&cityId=${encodeURIComponent(q.cityId)}` : ''}`,
    ),
  listings: (kind: ListingKind, cityId?: string, category?: string) =>
    api.get<Listing[]>(`/market/listings?kind=${kind}${cityId ? `&cityId=${encodeURIComponent(cityId)}` : ''}${category ? `&category=${category}` : ''}`),
  listing: (id: string) => api.get<Listing>(`/market/listings/${id}`),
  book: (id: string, body: Record<string, unknown>) => api.post<Booking>(`/market/listings/${id}/book`, body),
  myBookings: () => api.get<MyBooking[]>('/market/bookings/mine'),
  cancelBooking: (id: string) => api.post(`/market/bookings/${id}/cancel`),
  rateBooking: (id: string, rating: number) => api.post(`/market/bookings/${id}/rate`, { rating }),
  // executor
  profile: () => api.get<Profile | null>('/market/executor'),
  saveProfile: (body: Record<string, unknown>) => api.post<Profile>('/market/executor', body),
  feed: () => api.get<Job[]>('/market/executor/jobs'),
  work: () => api.get<Job[]>('/market/executor/work'),
  offer: (id: string, price: number, note?: string) => api.post(`/market/jobs/${id}/offer`, { price, ...(note ? { note } : {}) }),
  accept: (id: string) => api.post(`/market/jobs/${id}/accept`),
  release: (id: string) => api.post(`/market/jobs/${id}/release`),
  ownListings: () => api.get<OwnListing[]>('/market/executor/listings'),
  createListing: (body: Record<string, unknown>) => api.post<Listing>('/market/executor/listings', body),
  closeListing: (id: string) => api.post(`/market/executor/listings/${id}/close`),
  answerBooking: (id: string, action: 'confirm' | 'reject' | 'done') => api.post(`/market/bookings/${id}/${action}`),
};

export const JOB_STATUS: Record<JobStatus, Two> = {
  OPEN: ['Javob kutilmoqda', 'Ждём ответов'],
  ASSIGNED: ['Ijrochi tanlandi', 'Исполнитель выбран'],
  DONE: ['Bajarildi', 'Выполнено'],
  CANCELLED: ['Bekor qilindi', 'Отменено'],
  EXPIRED: ['Muddati o‘tdi', 'Срок истёк'],
};
export const BOOKING_STATUS: Record<BookingStatus, Two> = {
  PENDING: ['Tasdiq kutilmoqda', 'Ждёт подтверждения'],
  CONFIRMED: ['Tasdiqlangan', 'Подтверждено'],
  REJECTED: ['Rad etildi', 'Отклонено'],
  CANCELLED: ['Bekor qilindi', 'Отменено'],
  DONE: ['Bajarildi', 'Выполнено'],
};
