/**
 * Taximeter logic for the trial in Tarvuz Pro: GPS fixes -> kilometres and minutes -> the fare.
 * This file is a copy of src/core/tariff.ts and src/core/taximeter.ts of the repository tarvuz-taxi-core,
 * where the tests live. Change it there first, then copy here, so that the phone and the server count the same.
 */
/**
 * Расчёт стоимости поездки.
 * Параметры повторяют действующие тарифы службы: посадка, минимальная стоимость,
 * ступенчатая цена километра (до пяти порогов), отдельные цены по городу и за городом,
 * ожидание, остановки, простой, доплаты суммой или процентом, округление.
 */
export interface KmStep {
  /** порог расстояния от начала поездки в этой зоне, км */
  upToKm: number;
  price: number;
}

export interface ZoneRate {
  minCost: number;
  boarding: number;
  includedKm?: number;
  steps?: KmStep[];
  priceAfter: number;
}

export interface Tariff {
  name: string;
  city: ZoneRate;
  country: ZoneRate;
  /** бесплатное ожидание клиента, мин */
  freeWaitMin?: number;
  waitPriceMin?: number;
  /** ожидание входит в минимальную стоимость */
  waitInMinimum?: boolean;
  stopPriceMin?: number;
  idlePriceMin?: number;
  idleSpeedKmh?: number;
  roundTo?: number;
  roundUp?: boolean;
  currency?: string;
}

/** Доплата (атрибут заказа): фиксированная сумма и/или процент от суммы. */
export interface Surcharge {
  name: string;
  amount?: number;
  percent?: number;
}

/** Показания таксометра по завершении поездки. */
export interface TripMeter {
  cityKm?: number;
  countryKm?: number;
  waitMin?: number;
  stopMin?: number;
  idleMin?: number;
}

export interface Receipt {
  boarding: number;
  distance: number;
  waiting: number;
  stops: number;
  idle: number;
  surcharges: { name: string; amount: number }[];
  minimumApplied: boolean;
  total: number;
}

export function distanceCost(zone: ZoneRate, km: number): number {
  const included = zone.includedKm ?? 0;
  if (km <= included) return 0;
  let cost = 0;
  let start = included;
  const steps = [...(zone.steps ?? [])].sort((a, b) => a.upToKm - b.upToKm);
  for (const step of steps) {
    if (step.upToKm <= start) continue;
    const end = Math.min(km, step.upToKm);
    if (end > start) {
      cost += (end - start) * step.price;
      start = end;
    }
    if (start >= km) return cost;
  }
  if (km > start) cost += (km - start) * zone.priceAfter;
  return cost;
}

export function roundMoney(value: number, step = 100, up = true): number {
  const v = Math.round(value * 10000) / 10000;
  if (step <= 1) return up ? Math.ceil(v - 1e-9) : Math.round(v);
  const q = v / step;
  return (up ? Math.ceil(q - 1e-9) : Math.round(q)) * step;
}

/** Поездка, задевшая загород, берёт посадку и минимум загородной зоны. */
export function calculate(tariff: Tariff, trip: TripMeter, surcharges: Surcharge[] = []): Receipt {
  const cityKm = trip.cityKm ?? 0;
  const countryKm = trip.countryKm ?? 0;
  const outOfTown = countryKm > 0;
  const base = outOfTown ? tariff.country : tariff.city;

  let distance = distanceCost(tariff.city, cityKm);
  if (outOfTown) distance += distanceCost(tariff.country, countryKm);

  const paidWait = Math.max(0, (trip.waitMin ?? 0) - (tariff.freeWaitMin ?? 0));
  const waiting = paidWait * (tariff.waitPriceMin ?? 0);
  const stops = (trip.stopMin ?? 0) * (tariff.stopPriceMin ?? 0);
  const idle = (trip.idleMin ?? 0) * (tariff.idlePriceMin ?? 0);
  const waitInMinimum = tariff.waitInMinimum ?? true;

  let core = base.boarding + distance + stops + idle;
  if (waitInMinimum) core += waiting;
  const minimumApplied = core < base.minCost;
  let subtotal = Math.max(core, base.minCost);
  if (!waitInMinimum) subtotal += waiting;

  const lines: { name: string; amount: number }[] = [];
  let extra = 0;
  for (const s of surcharges) {
    const value = (s.amount ?? 0) + (subtotal * (s.percent ?? 0)) / 100;
    extra += value;
    lines.push({ name: s.name, amount: Math.round(value) });
  }

  return {
    boarding: base.boarding,
    distance: Math.round(distance),
    waiting: Math.round(waiting),
    stops: Math.round(stops),
    idle: Math.round(idle),
    surcharges: lines,
    minimumApplied,
    total: roundMoney(subtotal + extra, tariff.roundTo ?? 100, tariff.roundUp ?? true),
  };
}


/**
 * Таксометр: превращает точки GPS в километры и минуты.
 * Сервер пересчитывает записанный трек этим же алгоритмом и сверяет сумму.
 */
const EARTH_M = 6_371_008.8;

export interface Fix {
  /** время, секунды (unix) */
  t: number;
  lat: number;
  lon: number;
  accuracyM?: number;
  /** телефон сообщил о подмене координат */
  mock?: boolean;
}

export interface MeterConfig {
  maxAccuracyM: number;
  maxSpeedKmh: number;
  minMoveM: number;
  idleSpeedKmh: number;
  gapS: number;
}

export const DEFAULT_METER: MeterConfig = {
  maxAccuracyM: 30, // точки хуже отбрасываются
  maxSpeedKmh: 160, // скачок быстрее считается ошибкой GPS
  minMoveM: 8, // меньше этого считается дрожанием на месте
  idleSpeedKmh: 5, // ниже этой скорости идёт простой
  gapS: 20, // разрыв GPS дольше этого помечается
};

export interface MeterResult {
  cityKm: number;
  countryKm: number;
  totalKm: number;
  movingS: number;
  idleS: number;
  droppedAccuracy: number;
  droppedJump: number;
  gaps: number;
  /** километры, досчитанные через разрывы по прямой */
  gapKm: number;
  mockDetected: boolean;
  /** заказ уходит оператору на проверку */
  needsReview: boolean;
}

const rad = (d: number) => (d * Math.PI) / 180;

export function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = rad(lat1);
  const p2 = rad(lat2);
  const dp = p2 - p1;
  const dl = rad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.sqrt(a));
}

/** polygon — список [lat, lon]; используется для границы города. */
export function pointInPolygon(lat: number, lon: number, polygon: [number, number][]): boolean {
  let inside = false;
  for (let i = 0; i < polygon.length; i++) {
    const [la1, lo1] = polygon[i];
    const [la2, lo2] = polygon[(i + 1) % polygon.length];
    if (lo1 > lon !== lo2 > lon) {
      const cross = la1 + ((lon - lo1) * (la2 - la1)) / (lo2 - lo1);
      if (lat < cross) inside = !inside;
    }
  }
  return inside;
}

export function measure(
  fixes: Fix[],
  config: Partial<MeterConfig> = {},
  inCity?: (lat: number, lon: number) => boolean,
): MeterResult {
  const cfg = { ...DEFAULT_METER, ...config };
  const res = {
    cityKm: 0, countryKm: 0, movingS: 0, idleS: 0,
    droppedAccuracy: 0, droppedJump: 0, gaps: 0, gapKm: 0, mockDetected: false,
  };
  let anchor: Fix | null = null; // последняя принятая точка, от которой меряем путь
  let lastT = 0;
  for (const f of [...fixes].sort((a, b) => a.t - b.t)) {
    if (f.mock) res.mockDetected = true;
    if ((f.accuracyM ?? 10) > cfg.maxAccuracyM) {
      res.droppedAccuracy++;
      continue;
    }
    if (!anchor) {
      anchor = f;
      lastT = f.t;
      continue;
    }
    const dt = f.t - lastT;
    if (dt <= 0) continue;
    const dist = haversineM(anchor.lat, anchor.lon, f.lat, f.lon);
    const dtAnchor = f.t - anchor.t;
    const speed = dtAnchor > 0 ? (dist / dtAnchor) * 3.6 : 0;
    if (speed > cfg.maxSpeedKmh) {
      res.droppedJump++;
      continue;
    }
    if (dist < cfg.minMoveM) {
      // стоим на месте: время идёт в простой, путь не прибавляется
      res.idleS += dt;
      lastT = f.t;
      continue;
    }
    const km = dist / 1000;
    if (inCity ? inCity(f.lat, f.lon) : true) res.cityKm += km;
    else res.countryKm += km;
    if (dtAnchor > cfg.gapS && dt > cfg.gapS) {
      res.gaps++;
      res.gapKm += km;
    }
    if (speed < cfg.idleSpeedKmh) res.idleS += dt;
    else res.movingS += dt;
    anchor = f;
    lastT = f.t;
  }
  const totalKm = res.cityKm + res.countryKm;
  return {
    ...res,
    totalKm,
    needsReview: res.mockDetected || (totalKm > 0 && res.gapKm / totalKm > 0.15),
  };
}

/** The "Bo'ka" tariff as it stands in Taxi Master (December 2026). Later the tariff comes from the server. */
export const BOKA: Tariff = {
  name: 'Bo‘ka',
  city: { minCost: 5000, boarding: 5000, includedKm: 0.001, steps: [{ upToKm: 1, price: 3500 }], priceAfter: 3000 },
  country: { minCost: 6000, boarding: 6000, includedKm: 0.01, steps: [{ upToKm: 3, price: 3500 }, { upToKm: 5, price: 3400 }], priceAfter: 3300 },
  freeWaitMin: 2,
  waitPriceMin: 600,
  waitInMinimum: true,
  stopPriceMin: 600,
  idlePriceMin: 0,
  idleSpeedKmh: 5,
  roundTo: 100,
  roundUp: true,
};
