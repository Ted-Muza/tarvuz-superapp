/** Names of the market's services and specialities (the same keys as the backend's market.constants.ts). */
export const KINDS: Record<string, [string, string]> = {
  USTA: ['Мастер', 'Usta'],
  YUK: ['Грузовые', 'Yuk tashish'],
  TEXNIKA: ['Спецтехника', 'Maxsus texnika'],
  TRIP: ['Межгород', 'Shaharlararo'],
};
export const CATS: Record<string, [string, string]> = {
  plumber: ['Сантехник', 'Santexnik'],
  electrician: ['Электрик', 'Elektrik'],
  appliances: ['Бытовая техника', 'Maishiy texnika'],
  repair: ['Ремонт', 'Ta’mirlash'],
  cleaning: ['Уборка', 'Tozalash'],
  other: ['Другое', 'Boshqa'],
  santa: ['Дед Мороз', 'Qorbobo'],
  sober_driver: ['Трезвый водитель', 'Hushyor haydovchi'],
  jump_start: ['Прикурить авто', 'Mashinani o‘t oldirish'],
  damas: ['Дамас', 'Damas'],
  labo: ['Лабо', 'Labo'],
  isuzu: ['Исузу', 'Isuzu'],
  tow: ['Эвакуатор', 'Evakuator'],
  loaders: ['Грузчики', 'Yukchilar'],
  excavator: ['Экскаватор', 'Ekskavator'],
  crane: ['Автокран', 'Avtokran'],
  dump_truck: ['Самосвал', 'Samosval'],
  tractor: ['Трактор', 'Traktor'],
  trip: ['Поездка', 'Safar'],
};
export const FREIGHT = ['damas', 'labo', 'isuzu', 'tow', 'loaders'];
export const MACHINERY = ['excavator', 'crane', 'dump_truck', 'tractor'];
export const MASTERS = ['plumber', 'electrician', 'appliances', 'repair', 'cleaning', 'other'];
/** Ordered like a master, but each is its own service in the app (the home screen has a tile for it). */
export const SPECIAL = ['santa', 'sober_driver', 'jump_start'];
export const money = (v: string | number | null | undefined) => (v == null ? '—' : `${Math.round(Number(v)).toLocaleString('ru-RU')} сум`);
