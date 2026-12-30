import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, readSaved, writeSaved } from '@/go/lib/api';
import { storage } from '@/go/web/storage';
import { getUserPosition } from './position';

export interface City {
  id: string;
  name: string;
  nameUz?: string | null;
  centerLat: number;
  centerLng: number;
  zoom: number;
}

export interface KnownPosition {
  lat: number;
  lng: number;
}

/** The city's name in the language of the interface. */
export function cityName(city: City, locale: 'ru' | 'uz'): string {
  return locale === 'uz' ? city.nameUz || city.name : city.name;
}

const STORAGE_KEY = 'tarvuz_city_id';
const ASKED_KEY = 'tarvuz_location_asked';
const POSITION_KEY = 'tarvuz_last_position';

function read(key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    storage.setItem(key, value);
  } catch {
    // private mode: it just is not remembered
  }
}

function readPosition(): KnownPosition | null {
  try {
    const raw = JSON.parse(read(POSITION_KEY) ?? 'null');
    return raw && Number.isFinite(raw.lat) && Number.isFinite(raw.lng) ? { lat: raw.lat, lng: raw.lng } : null;
  } catch {
    return null;
  }
}

function kmBetween(a: KnownPosition, b: KnownPosition): number {
  const rad = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/**
 * Where a map with no chosen point yet should open: on the client when the phone is within reach of the city (so the
 * pin is a tap away), otherwise on the city's own centre; null when there is neither.
 */
export function mapStart(city: City | null, position: KnownPosition | null): { center: [number, number]; zoom: number } | null {
  if (position && (!city || kmBetween(position, { lat: city.centerLat, lng: city.centerLng }) <= 30)) {
    return { center: [position.lat, position.lng], zoom: 16 };
  }
  return city ? { center: [city.centerLat, city.centerLng], zoom: Math.max(city.zoom, 14) } : null;
}

/** How the "find me" attempt ended: the city was found, the phone is somewhere we do not work yet, or no position at all. */
export type LocateResult = 'found' | 'outside' | 'failed';

interface CityState {
  cities: City[];
  /** The list of cities has arrived (or could not be loaded) — screens may fetch their restaurant lists now. */
  ready: boolean;
  /** The client's city; null only while there is more than one city and they have not chosen yet. */
  city: City | null;
  /** What to filter restaurant lists by: the city's id — or undefined while there is only one city (nothing to separate). */
  cityId: string | undefined;
  /** More than one city and none chosen: the picker is shown and nothing else makes sense yet. */
  mustChoose: boolean;
  /** Restaurant lists may be fetched now: the cities are known and, if there are several, one is chosen. */
  canList: boolean;
  /** The client has already been asked for their location on this device (they agreed, refused or chose to skip). */
  locationAsked: boolean;
  /** Where the phone was the last time it told us (a map with no point yet opens there). */
  lastPosition: KnownPosition | null;
  pickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
  chooseCity: (id: string) => void;
  /** Asks the phone where it is, remembers the answer and, when it lies in one of our cities, switches to that city. */
  locate: () => Promise<LocateResult>;
  /** "Not now": nothing is requested and the question is not repeated on every visit. */
  skipLocation: () => void;
}

const CityContext = createContext<CityState>({
  cities: [],
  ready: true,
  city: null,
  cityId: undefined,
  mustChoose: false,
  canList: true,
  locationAsked: true,
  lastPosition: null,
  pickerOpen: false,
  openPicker: () => undefined,
  closePicker: () => undefined,
  chooseCity: () => undefined,
  locate: async () => 'failed',
  skipLocation: () => undefined,
});

export function useCity() {
  return useContext(CityContext);
}

/**
 * Which city the client is in. With a single city there is nothing to choose and everything works as before; once
 * there are several, the client picks one (or lets the phone find it), the choice is remembered on the device, and
 * every list of restaurants is limited to that city. The location question itself is asked once, on the first visit
 * (see LocationAsk) and the answer is kept so the delivery map can open where the client is.
 */
export function CityProvider({ children }: { children: ReactNode }) {
  // The list of cities kept from the last start: the restaurants are asked for at once, without waiting for /cities
  // (on a bad connection that one request used to hold the whole home screen empty for up to a minute).
  const [cities, setCities] = useState<City[]>(() => readSaved<City[]>('/cities') ?? []);
  const [ready, setReady] = useState(() => readSaved<City[]>('/cities') !== null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [locationAsked, setLocationAsked] = useState(true); // true until storage has been read — no flash of the question
  const [lastPosition, setLastPosition] = useState<KnownPosition | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    setChosenId(read(STORAGE_KEY));
    setLocationAsked(read(ASKED_KEY) === '1');
    setLastPosition(readPosition());
    // a first start with nothing kept: wait for the cities a moment only, then show every restaurant
    const giveUp = setTimeout(() => setReady(true), 2000);
    api
      .get<City[]>('/cities')
      .then((list) => {
        setCities(list);
        writeSaved('/cities', list);
      })
      .catch(() => undefined) // the app still works with the list it has (or showing every restaurant)
      .finally(() => {
        clearTimeout(giveUp);
        setReady(true);
      });
    return () => clearTimeout(giveUp);
  }, []);

  const city = useMemo(() => cities.find((c) => c.id === chosenId) ?? (cities.length === 1 ? cities[0] : null), [cities, chosenId]);
  const mustChoose = ready && cities.length > 1 && !city;

  const chooseCity = useCallback((id: string) => {
    setChosenId(id);
    setPickerOpen(false);
    write(STORAGE_KEY, id);
  }, []);

  const markAsked = useCallback(() => {
    setLocationAsked(true);
    write(ASKED_KEY, '1');
  }, []);

  const locate = useCallback(async (): Promise<LocateResult> => {
    let pos: KnownPosition;
    try {
      pos = await getUserPosition();
    } catch {
      markAsked(); // refused or unavailable: do not ask again on every visit — the button on the map still works
      return 'failed';
    }
    markAsked();
    setLastPosition(pos);
    write(POSITION_KEY, JSON.stringify(pos));
    try {
      const { city: found } = await api.get<{ city: City | null }>(`/cities/resolve?lat=${pos.lat}&lng=${pos.lng}`);
      if (found && cities.some((c) => c.id === found.id)) {
        chooseCity(found.id);
        return 'found';
      }
    } catch {
      // the server could not tell: the client picks from the list
    }
    return 'outside';
  }, [cities, chooseCity, markAsked]);

  const value = useMemo<CityState>(
    () => ({
      cities,
      ready,
      city,
      cityId: cities.length > 1 ? city?.id : undefined,
      mustChoose,
      canList: ready && !mustChoose,
      locationAsked,
      lastPosition,
      pickerOpen,
      openPicker: () => setPickerOpen(true),
      closePicker: () => setPickerOpen(false),
      chooseCity,
      locate,
      skipLocation: markAsked,
    }),
    [cities, ready, city, mustChoose, locationAsked, lastPosition, pickerOpen, chooseCity, locate, markAsked],
  );

  return <CityContext.Provider value={value}>{children}</CityContext.Provider>;
}
