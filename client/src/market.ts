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
  santa: ['Qorbobo', 'Дед Мороз'],
  sober_driver: ['Hushyor haydovchi', 'Трезвый водитель'],
  jump_start: ['Mashinani o‘t oldirish', 'Прикурить авто'],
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
  USTA: ['plumber', 'electrician', 'appliances', 'repair', 'cleaning', 'other', 'santa', 'sober_driver', 'jump_start'],
  YUK: ['damas', 'labo', 'isuzu', 'tow', 'loaders'],
  TEXNIKA: ['excavator', 'crane', 'dump_truck', 'tractor', 'other'],
  TRIP: ['trip'],
};

/**
 * Services ordered like a master (the client says where and when, executors name a price, the client picks one) that are
 * not a master: each has its own tile on the home screen and its own words on the request form, and is not offered among
 * the masters. An executor picks them in his profile like any other speciality.
 */
export const SPECIAL_JOBS = ['santa', 'sober_driver', 'jump_start'] as const;
export type SpecialJob = (typeof SPECIAL_JOBS)[number];
export const isSpecial = (key: string | null | undefined): key is SpecialJob => SPECIAL_JOBS.includes(key as SpecialJob);
/** What the masters' form offers to choose from. */
export const MASTER_CATEGORIES = CATEGORIES.USTA.filter((k) => !isSpecial(k));

type SpecialText = { title: Two; ask: Two; hint: Two; where: Two; later?: boolean };
/** The words of the request form for each of them. `later` — the client usually wants a day and an hour, not "now". */
export const SPECIAL_TEXT: Record<SpecialJob, SpecialText> = {
  santa: {
    title: ['Qorboboni chaqirish', 'Вызвать Деда Мороза'],
    ask: ['Nechta bola, yoshi, ismlari? Sovg‘ani o‘zingiz berasizmi?', 'Сколько детей, возраст, имена? Подарки передадите сами?'],
    hint: ['Qorbobolar narx taklif qiladi, siz tanlaysiz. To‘lov — tashrifdan keyin, naqd.', 'Деды Морозы предложат цену, вы выберете. Оплата — после визита, наличными.'],
    where: ['Qayerga kelsin', 'Куда приехать'],
    later: true,
  },
  sober_driver: {
    title: ['Hushyor haydovchi', 'Трезвый водитель'],
    ask: ['Qayerga borish kerak? Mashina rusumi, uzatmalar qutisi', 'Куда ехать? Марка машины, коробка передач'],
    hint: ['Haydovchi sizni o‘z mashinangizda uyingizga olib boradi. Narxni haydovchilar taklif qiladi.', 'Водитель отвезёт вас домой на вашей машине. Цену предложат водители.'],
    where: ['Siz hozir qayerdasiz', 'Где вы сейчас'],
  },
  jump_start: {
    title: ['Mashinani o‘t oldirish', 'Прикурить авто'],
    ask: ['Mashina rusumi? Nima bo‘ldi: akkumulyator o‘tirdimi?', 'Марка машины? Что случилось: сел аккумулятор?'],
    hint: ['Haydovchi simlar bilan keladi va mashinangizni o‘t oldiradi. Narxni haydovchilar taklif qiladi.', 'Водитель приедет с проводами и заведёт вашу машину. Цену предложат водители.'],
    where: ['Mashina qayerda turibdi', 'Где стоит машина'],
  },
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
  /** What the server knows: { USTA: [...], YUK: [...], ... }. A speciality the server does not list cannot be saved or ordered. */
  categories: () => api.getCached<Record<string, string[]>>('/market/categories', 600_000),
  // client
  createJob: (body: Record<string, unknown>) => api.post<{ id: string; price: string | null }>('/market/jobs', body),
  myJobs: () => api.get<Job[]>('/market/jobs/mine'),
  job: (id: string) => api.get<JobDetail>(`/market/jobs/${id}`),
  choose: (id: string, offerId: string) => api.post(`/market/jobs/${id}/choose`, { offerId }),
  cancelJob: (id: string) => api.post(`/market/jobs/${id}/cancel`),
  finishJob: (id: string) => api.post(`/market/jobs/${id}/done`),
  rateJob: (id: string, rating: number) => api.post(`/market/jobs/${id}/rate`, { rating }),
  /** The price of one visit that staff set for a service (Father Frost, a sober driver, a jump start); null — executors offer their own. */
  fixedPrice: (category: string, cityId?: string) => api.get<{ price: number | null }>(`/market/quote?category=${category}${cityId ? `&cityId=${encodeURIComponent(cityId)}` : ''}`),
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
