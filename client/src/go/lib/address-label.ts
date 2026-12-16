/** What kind of place a saved address is, judged by the name the client gave it (any language the app speaks). */
export type AddressKind = 'home' | 'work' | 'other';

const HOME = ['дом', 'uy', 'home', 'уй'];
const WORK = ['работа', 'ish', 'work', 'офис', 'office'];

export function addressKind(label?: string | null): AddressKind {
  const name = (label ?? '').trim().toLowerCase();
  if (HOME.includes(name)) return 'home';
  if (WORK.includes(name)) return 'work';
  return 'other';
}

export function addressIcon(label?: string | null): string {
  const kind = addressKind(label);
  return kind === 'home' ? '🏠' : kind === 'work' ? '💼' : '📍';
}
