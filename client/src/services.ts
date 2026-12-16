/** Tiles on the home screen. `route` is where the tile leads; services without a backend yet open the "coming soon" screen. */
export type ServiceKind = 'usta' | 'yuk' | 'texnika' | 'shaharlararo' | 'elonlar' | 'evakuator';

export type ServiceInfo = { kind: ServiceKind; title: string; ru: string; glyph: string; about: string };

export const services: ServiceInfo[] = [
  { kind: 'usta', title: 'Usta', ru: 'Мастер', glyph: '🔧', about: 'Santexnik, elektrik, ta’mirlash ustalari · Сантехник, электрик, ремонт' },
  { kind: 'yuk', title: 'Yuk tashish', ru: 'Грузовые', glyph: '🚚', about: 'Damas, Labo, Isuzu, yuk ortuvchilar · Грузовые машины и грузчики' },
  { kind: 'texnika', title: 'Maxsus texnika', ru: 'Спецтехника', glyph: '🚜', about: 'Ekskavator, avtokran, samosval · Экскаватор, автокран, самосвал' },
  { kind: 'shaharlararo', title: 'Shaharlararo', ru: 'Межгород', glyph: '🛣️', about: 'Bo‘ka ↔ Toshkent va boshqa yo‘nalishlar · Поездки между городами' },
  { kind: 'elonlar', title: 'E’lonlar', ru: 'Объявления', glyph: '📢', about: 'Sotish, sotib olish, ijara · Купля, продажа, аренда' },
  { kind: 'evakuator', title: 'Evakuator', ru: 'Эвакуатор', glyph: '🛻', about: 'Avtomobilni olib ketish · Эвакуация автомобиля' },
];

export function serviceByKind(kind: string | undefined): ServiceInfo | undefined {
  return services.find((s) => s.kind === kind);
}
