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
  /** порог расстояния от начала поездки (общего, по всем зонам), км */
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
  /** граница города: точки [широта, долгота]. Внутри действует городская зона, снаружи загородная. */
  cityPolygon?: [number, number][];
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
  /** надбавки по времени суток, например ночная */
  timeSurcharges?: TimeSurcharge[];
}

/**
 * Надбавка по времени суток: фиксированная сумма к заказу, созданному в окне [from, to).
 * Окно может переходить через полночь (22:00–08:00). Время и даты местные.
 */
export interface TimeSurcharge {
  name: string;
  /** 'HH:MM', включительно */
  from: string;
  /** 'HH:MM', не включая */
  to: string;
  amount: number;
  /** 'YYYY-MM-DD', с этой даты включительно */
  validFrom?: string;
  /** 'YYYY-MM-DD', до этой даты, не включая её */
  validUntil?: string;
}

/** Доплата (атрибут заказа): фиксированная сумма и/или процент от суммы. */
export interface Surcharge {
  name: string;
  amount?: number;
  percent?: number;
}

/** Участок поездки в одной зоне. */
export interface TripSegment {
  zone: 'city' | 'country';
  km: number;
}

/** Показания таксометра по завершении поездки. */
export interface TripMeter {
  cityKm?: number;
  countryKm?: number;
  /**
   * Участки в порядке проезда. Нужны для смешанных поездок: цена километра зависит от того,
   * сколько уже проехано с начала поездки. Если не заданы, считается, что город был первым.
   */
  segments?: TripSegment[];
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

const rateAt = (zone: ZoneRate, km: number): { price: number; until: number } => {
  const steps = [...(zone.steps ?? [])].sort((x, y) => x.upToKm - y.upToKm);
  for (const step of steps) if (km < step.upToKm - 1e-9) return { price: step.price, until: step.upToKm };
  return { price: zone.priceAfter, until: Infinity };
};

/**
 * Стоимость расстояния по участкам. Пороги ступеней отсчитываются от начала всей поездки,
 * а цена берётся из таблицы той зоны, где машина едет сейчас. Так считает Такси Мастер:
 * проверено на чеках смешанных поездок за 22.12.2026.
 */
export function segmentsCost(tariff: Tariff, segments: TripSegment[]): number {
  const list = segments.filter((x) => x.km > 0);
  if (!list.length) return 0;
  let pos = 0;
  let cost = 0;
  let free = tariff[list[0].zone].includedKm ?? 0; // бесплатные метры в начале поездки
  for (const seg of list) {
    const zone = tariff[seg.zone];
    const end = pos + seg.km;
    while (pos < end - 1e-12) {
      if (free > 0) {
        const skip = Math.min(free, end - pos);
        free -= skip;
        pos += skip;
        continue;
      }
      const { price, until } = rateAt(zone, pos);
      const next = Math.min(end, until);
      cost += (next - pos) * price;
      pos = next;
    }
  }
  return cost;
}

/** Стоимость расстояния для поездки в одной зоне. */
export function distanceCost(zone: ZoneRate, km: number): number {
  const t = { city: zone, country: zone } as Tariff;
  return segmentsCost(t, [{ zone: 'city', km }]);
}

export function roundMoney(value: number, step = 100, up = true): number {
  const v = Math.round(value * 10000) / 10000;
  if (step <= 1) return up ? Math.ceil(v - 1e-9) : Math.round(v);
  const q = v / step;
  return (up ? Math.ceil(q - 1e-9) : Math.round(q)) * step;
}

/** Поездка, задевшая загород, берёт посадку и минимум загородной зоны. */
export function calculate(tariff: Tariff, trip: TripMeter, surcharges: Surcharge[] = []): Receipt {
  const segments: TripSegment[] = trip.segments ?? [
    { zone: 'city', km: trip.cityKm ?? 0 },
    { zone: 'country', km: trip.countryKm ?? 0 },
  ];
  const outOfTown = segments.some((x) => x.zone === 'country' && x.km > 0);
  const base = outOfTown ? tariff.country : tariff.city;
  const distance = segmentsCost(tariff, segments);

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

const minutesOf = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/**
 * Продолжение поездки: водитель по ошибке закрыл заказ и везёт того же клиента дальше.
 * Посадка и минимальная стоимость второй раз не берутся, а цена километра продолжается с того места,
 * где закончился закрытый заказ (prevSegments), как если бы поездку не прерывали.
 * Из доплат повторяются только процентные (например «5 kishi +25%»): суммы уже взяты в первом заказе.
 */
export function calculateContinuation(tariff: Tariff, prevSegments: TripSegment[], trip: TripMeter, surcharges: Surcharge[] = []): Receipt {
  const now: TripSegment[] = trip.segments ?? [
    { zone: 'city', km: trip.cityKm ?? 0 },
    { zone: 'country', km: trip.countryKm ?? 0 },
  ];
  const distance = Math.max(0, segmentsCost(tariff, [...prevSegments, ...now]) - segmentsCost(tariff, prevSegments));
  const stops = (trip.stopMin ?? 0) * (tariff.stopPriceMin ?? 0);
  const idle = (trip.idleMin ?? 0) * (tariff.idlePriceMin ?? 0);
  const subtotal = distance + stops + idle;
  const lines: { name: string; amount: number }[] = [];
  let extra = 0;
  for (const s of surcharges) {
    if (!s.percent) continue;
    const value = (subtotal * s.percent) / 100;
    extra += value;
    lines.push({ name: s.name, amount: Math.round(value) });
  }
  return {
    boarding: 0,
    distance: Math.round(distance),
    waiting: 0,
    stops: Math.round(stops),
    idle: Math.round(idle),
    surcharges: lines,
    minimumApplied: false,
    total: subtotal + extra > 0 ? roundMoney(subtotal + extra, tariff.roundTo ?? 100, tariff.roundUp ?? true) : 0,
  };
}


/** Тариф в том виде, в каком он хранится в базе (seed/tariff_boka.json). */
export function tariffFromJson(d: any): Tariff {
  const zone = (z: any): ZoneRate => ({
    minCost: z.min_cost,
    boarding: z.boarding,
    includedKm: z.included_km ?? 0,
    steps: (z.steps ?? []).map((s: any) => ({ upToKm: s.up_to_km, price: s.price })),
    priceAfter: z.price_after,
  });
  return {
    name: d.name,
    city: zone(d.city),
    country: zone(d.country),
    freeWaitMin: d.free_wait_min,
    waitPriceMin: d.wait_price_min,
    waitInMinimum: d.wait_in_minimum,
    stopPriceMin: d.stop_price_min,
    idlePriceMin: d.idle_price_min,
    idleSpeedKmh: d.idle_speed_kmh,
    roundTo: d.round_to,
    roundUp: d.round_up,
    currency: d.currency,
    cityPolygon: Array.isArray(d.city_polygon) && d.city_polygon.length >= 3 ? d.city_polygon.map((p: any) => [Number(p[0]), Number(p[1])] as [number, number]) : undefined,
    timeSurcharges: (d.time_surcharges ?? []).map((r: any) => ({
      name: r.name,
      from: r.from,
      to: r.to,
      amount: r.amount,
      validFrom: r.valid_from,
      validUntil: r.valid_until,
    })),
  };
}

/**
 * Какие надбавки по времени действуют для заказа, созданного в момент `at`.
 * `utcOffsetMin` — смещение местного времени от UTC в минутах (Ташкент: +300, без перевода часов).
 */
export function activeTimeSurcharges(tariff: Tariff, at: Date, utcOffsetMin = 300): Surcharge[] {
  const local = new Date(at.getTime() + utcOffsetMin * 60_000);
  const day = local.toISOString().slice(0, 10);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const out: Surcharge[] = [];
  for (const r of tariff.timeSurcharges ?? []) {
    if (r.validFrom && day < r.validFrom) continue;
    if (r.validUntil && day >= r.validUntil) continue;
    const from = minutesOf(r.from);
    const to = minutesOf(r.to);
    const inside = from <= to ? minute >= from && minute < to : minute >= from || minute < to;
    if (inside) out.push({ name: r.name, amount: r.amount });
  }
  return out;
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
  /** скорость по данным приёмника GPS, м/с: пишется в трек для разбора поездок, в расчёте пока не участвует */
  speed?: number;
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
  minMoveM: 8, // при плохой точности после остановки движением считается только отъезд дальше этого: иначе это дрожание GPS
  idleSpeedKmh: 5, // ниже этой скорости идёт простой: время считается, метры в оплату не идут
  gapS: 20, // разрыв GPS дольше этого помечается
};

export interface MeterResult {
  cityKm: number;
  countryKm: number;
  /** участки по зонам в порядке проезда: нужны для расчёта смешанных поездок */
  segments: { zone: 'city' | 'country'; km: number }[];
  /** оплачиваемый путь: город плюс загород */
  totalKm: number;
  /** путь на скорости ниже порога простоя: в оплату не идёт, как в Такси Мастер */
  idleKm: number;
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

/**
 * Километры и минуты по точкам GPS.
 *
 * Правило простоя повторяет Такси Мастер (сверено на поездке 25.12.2026, 52 км: общий путь у обоих 52,03 км,
 * в оплату Такси Мастер взял 51,98): пока машина едет медленнее порога простоя, идёт время простоя, а метры
 * в оплату не попадают. Скорость берётся по шагу между соседними точками.
 *
 * Защита от дрожания GPS: после остановки шаг считается движением, только когда машина отъехала от места
 * остановки дальше порога: от 3 м при точной навигации до minMoveM при плохой или неизвестной точности.
 * Тогда в оплату идёт всё расстояние от места остановки. Остаток пути перед остановкой досчитывается.
 */
export function measure(
  fixes: Fix[],
  config: Partial<MeterConfig> = {},
  inCity?: (lat: number, lon: number) => boolean,
): MeterResult {
  const cfg = { ...DEFAULT_METER, ...config };
  const res = {
    cityKm: 0, countryKm: 0, segments: [] as { zone: 'city' | 'country'; km: number }[], idleKm: 0, movingS: 0, idleS: 0,
    droppedAccuracy: 0, droppedJump: 0, gaps: 0, gapKm: 0, mockDetected: false,
  };
  const bill = (km: number, f: Fix) => {
    const zone = (inCity ? inCity(f.lat, f.lon) : true) ? 'city' : 'country';
    if (zone === 'city') res.cityKm += km;
    else res.countryKm += km;
    const last = res.segments[res.segments.length - 1];
    if (last && last.zone === zone) last.km += km;
    else res.segments.push({ zone, km });
  };
  let prev: Fix | null = null; // предыдущая принятая точка: от неё считаются шаг и его скорость
  let anchor: Fix | null = null; // место, до которого путь уже учтён (оплачен или оставлен в простое)
  let moving = false; // машина едет; после медленного шага движение надо подтвердить отъездом
  let pendingS = 0; // время быстрых шагов, ещё не подтверждённых отъездом
  for (const f of [...fixes].sort((a, b) => a.t - b.t)) {
    if (f.mock) res.mockDetected = true;
    if ((f.accuracyM ?? 10) > cfg.maxAccuracyM) {
      res.droppedAccuracy++;
      continue;
    }
    if (!prev || !anchor) {
      prev = f;
      anchor = f;
      continue;
    }
    const dt = f.t - prev.t;
    if (dt <= 0) continue;
    const step = haversineM(prev.lat, prev.lon, f.lat, f.lon);
    const speed = (step / dt) * 3.6;
    if (speed > cfg.maxSpeedKmh) {
      res.droppedJump++;
      continue;
    }
    if (speed < cfg.idleSpeedKmh) {
      if (moving) {
        // машина докатилась до остановки: остаток пути до предыдущей точки пройден на скорости, он оплачивается
        const rest = haversineM(anchor.lat, anchor.lon, prev.lat, prev.lon) / 1000;
        if (rest > 0) bill(rest, prev);
        res.movingS += pendingS;
        pendingS = 0;
        anchor = prev;
      }
      // стоим или ползём: идёт простой, метры в оплату не попадают
      res.idleS += dt + pendingS;
      res.idleKm += haversineM(anchor.lat, anchor.lon, f.lat, f.lon) / 1000;
      pendingS = 0;
      moving = false;
      anchor = f;
    } else {
      const away = haversineM(anchor.lat, anchor.lon, f.lat, f.lon);
      // сколько надо отъехать, чтобы шаг считался движением: не больше minMoveM и не меньше 3 м,
      // а между ними по точности, которую сообщил телефон (при точности 1-2 м короткий рывок в пробке настоящий)
      const need = Math.min(cfg.minMoveM, Math.max(3, f.accuracyM ?? 10, anchor.accuracyM ?? 10));
      if (away < need) {
        // путь копится до этого порога; после остановки это ещё может быть дрожание GPS
        pendingS += dt;
      } else {
        const km = away / 1000;
        bill(km, f);
        res.movingS += dt + pendingS;
        if (dt > cfg.gapS) {
          res.gaps++;
          res.gapKm += km;
        }
        pendingS = 0;
        moving = true;
        anchor = f;
      }
    }
    prev = f;
  }
  if (moving && prev && anchor) {
    const rest = haversineM(anchor.lat, anchor.lon, prev.lat, prev.lon) / 1000;
    if (rest > 0) bill(rest, prev);
    res.movingS += pendingS;
  } else {
    res.idleS += pendingS;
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
