import { Linking, Platform } from 'react-native';

/** The Tarvuz Go app (mobile/client-native in delivery-platform): its URL scheme and store pages. */
const GO_SCHEME_URL = 'tarvuzgo://';
const GO_PLAY_URL = 'https://play.google.com/store/apps/details?id=uz.tarvuzgo.app';
const GO_APP_STORE_URL = 'https://apps.apple.com/app/id6841954795';

/**
 * Delivery lives in the Tarvuz Go app: open it if it is installed, otherwise its page in the store.
 * The client signs in there with the same phone number, so orders, addresses and cashback are the same account.
 */
export async function openTarvuzGo(): Promise<void> {
  try {
    await Linking.openURL(GO_SCHEME_URL);
  } catch {
    await Linking.openURL(Platform.OS === 'ios' ? GO_APP_STORE_URL : GO_PLAY_URL);
  }
}
