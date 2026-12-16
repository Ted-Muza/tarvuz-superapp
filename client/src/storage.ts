import * as SecureStore from 'expo-secure-store';

export const keys = {
  goToken: 'tarvuz.goToken',
  taxiToken: 'tarvuz.taxiToken',
};

export async function load(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

export async function save(key: string, value: string | null): Promise<void> {
  try {
    if (value === null) await SecureStore.deleteItemAsync(key);
    else await SecureStore.setItemAsync(key, value);
  } catch {
    // storage unavailable: the session lives until the app is closed
  }
}
