import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';

/**
 * Which navigator the driver's "Navigator" button opens. 'tarvuz' is the navigator built into Tarvuz Pro (our own map and
 * routes); the others hand the destination to an app the driver already has, the way most driver apps do it.
 * 'ask' lets the phone show its own list of map apps.
 */
export type NavApp = 'tarvuz' | 'yandexnavi' | 'yandexmaps' | 'dgis' | 'google' | 'ask';
export type NavPoint = { lat: number | null; lon: number | null; text: string };

const KEY = 'taxiDriver.navApp.v1';
const AUTO = 'taxiDriver.navAuto.v1';

export const NAV_APPS: { id: NavApp; ru: string; uz: string }[] = [
  { id: 'tarvuz', ru: 'Tarvuz (встроенный)', uz: 'Tarvuz (ichki)' },
  { id: 'yandexnavi', ru: 'Яндекс Навигатор', uz: 'Yandex Navigator' },
  { id: 'yandexmaps', ru: 'Яндекс Карты', uz: 'Yandex Xaritalar' },
  { id: 'dgis', ru: '2ГИС', uz: '2GIS' },
  { id: 'google', ru: 'Google Карты', uz: 'Google Xaritalar' },
  { id: 'ask', ru: 'Выбор телефона', uz: 'Telefon tanlovi' },
];
const SCHEME: Record<Exclude<NavApp, 'tarvuz' | 'ask'>, string> = { yandexnavi: 'yandexnavi://', yandexmaps: 'yandexmaps://', dgis: 'dgis://', google: 'google.navigation:q=0,0' };

export async function getNavApp(): Promise<NavApp> {
  const v = (await AsyncStorage.getItem(KEY)) as NavApp | null;
  return v && NAV_APPS.some((a) => a.id === v) ? v : 'tarvuz';
}
export const setNavApp = (a: NavApp) => AsyncStorage.setItem(KEY, a);
/** Open the navigator by itself as soon as an order is accepted and when the trip begins. */
export const getNavAuto = async () => (await AsyncStorage.getItem(AUTO)) === '1';
export const setNavAuto = (on: boolean) => AsyncStorage.setItem(AUTO, on ? '1' : '0');

/** Which of the outside navigators are installed on this phone (Android answers only for the schemes listed in the manifest). */
export async function installedNavApps(): Promise<NavApp[]> {
  const out: NavApp[] = [];
  for (const [id, url] of Object.entries(SCHEME) as [NavApp, string][]) {
    try {
      if (await Linking.canOpenURL(url)) out.push(id);
    } catch {
      /* not installed */
    }
  }
  return out;
}

/** The link that makes the chosen app build a driving route to the point (from where the driver is now). */
export function navUrl(app: NavApp, to: NavPoint, from?: { lat: number; lon: number } | null): string {
  const has = to.lat != null && to.lon != null;
  const q = encodeURIComponent(to.text);
  switch (app) {
    case 'yandexnavi':
      return has ? `yandexnavi://build_route_on_map?lat_to=${to.lat}&lon_to=${to.lon}` : `yandexnavi://map_search?text=${q}`;
    case 'yandexmaps':
      return has ? `yandexmaps://maps.yandex.ru/?rtext=${from ? `${from.lat},${from.lon}` : ''}~${to.lat},${to.lon}&rtt=auto` : `yandexmaps://maps.yandex.ru/?text=${q}`;
    case 'dgis':
      return has ? `dgis://2gis.ru/routeSearch/rsType/car/to/${to.lon},${to.lat}` : `dgis://2gis.ru/search/${q}`;
    case 'google':
      return `google.navigation:q=${has ? `${to.lat},${to.lon}` : q}&mode=d`;
    default:
      return has ? `geo:${to.lat},${to.lon}?q=${to.lat},${to.lon}(${q})` : `geo:0,0?q=${q}`;
  }
}

/**
 * Opens the destination in an outside navigator. If the chosen app is not on the phone, the phone's own list of map apps
 * is shown instead. Returns false when nothing could be opened at all.
 */
export async function openExternalNav(app: NavApp, to: NavPoint, from?: { lat: number; lon: number } | null): Promise<boolean> {
  const first = app === 'tarvuz' ? 'ask' : app;
  for (const a of first === 'ask' ? (['ask'] as NavApp[]) : ([first, 'ask'] as NavApp[])) {
    try {
      await Linking.openURL(navUrl(a, to, from));
      return true;
    } catch {
      /* try the next way */
    }
  }
  return false;
}
