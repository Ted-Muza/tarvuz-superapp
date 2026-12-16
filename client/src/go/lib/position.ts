import * as Location from 'expo-location';

export type PositionErrorKind = 'unsupported' | 'denied' | 'failed';

export class PositionError extends Error {
  constructor(public kind: PositionErrorKind) {
    super(kind);
  }
}

/** Where the phone is: the last known fix when it is fresh, otherwise a new one (the same contract as the website's). */
export async function getUserPosition(): Promise<{ lat: number; lng: number }> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) throw new PositionError('denied');
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 200 });
    if (last) return { lat: last.coords.latitude, lng: last.coords.longitude };
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    throw new PositionError('failed');
  }
}
