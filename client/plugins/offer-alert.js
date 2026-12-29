const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Tarvuz Pro only: the card of a new order over other apps and over the lock screen (modules/offer-alert). The module's
 * code is in both apps; without these lines of the manifest it can do nothing, so the clients' app asks for nothing new.
 */
module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    const { manifest } = c.modResults;
    manifest['uses-permission'] = manifest['uses-permission'] ?? [];
    for (const p of ['USE_FULL_SCREEN_INTENT', 'SYSTEM_ALERT_WINDOW', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS']) {
      const name = `android.permission.${p}`;
      const has = manifest['uses-permission'].find((x) => x.$['android:name'] === name);
      if (has) delete has.$['tools:node'];
      else manifest['uses-permission'].push({ $: { 'android:name': name } });
    }
    const app = manifest.application[0];
    app.activity = [
      ...(app.activity ?? []),
      {
        $: {
          'android:name': 'uz.tarvuz.offer.OfferActivity',
          'android:exported': 'false',
          'android:launchMode': 'singleTask',
          'android:taskAffinity': '',
          'android:excludeFromRecents': 'true',
          'android:showWhenLocked': 'true',
          'android:turnScreenOn': 'true',
          'android:theme': '@android:style/Theme.Translucent.NoTitleBar',
        },
      },
    ];
    app.receiver = [...(app.receiver ?? []), { $: { 'android:name': 'uz.tarvuz.offer.OfferReceiver', 'android:exported': 'false' } }];
    // the service of expo-notifications has priority -1: this one is asked first and passes on what is not an offer
    app.service = [
      ...(app.service ?? []),
      {
        $: { 'android:name': 'uz.tarvuz.offer.OfferPushService', 'android:exported': 'false' },
        'intent-filter': [{ action: [{ $: { 'android:name': 'com.google.firebase.MESSAGING_EVENT' } }] }],
      },
    ];
    return c;
  });
