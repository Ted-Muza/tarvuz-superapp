/**
 * One code base, two apps. `APP_VARIANT=pro` builds Tarvuz Pro — the app of the executors (masters, freight drivers,
 * machinery owners, intercity drivers): its own package, name and icon, and its home is the executor screen (app/pro).
 * Without the variable this file changes nothing and the app is Tarvuz, exactly as app.json describes it.
 */
const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Tarvuz Pro hands a route to the navigator the driver chose (Yandex Navigator, Yandex Maps, 2GIS, Google Maps). Android 11+
 * tells an app whether another app is installed only for the link schemes declared here.
 */
const withNavigatorQueries = (config) =>
  withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;
    const intents = ['yandexnavi', 'yandexmaps', 'dgis', 'google.navigation', 'geo'].map((scheme) => ({
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      data: [{ $: { 'android:scheme': scheme } }],
    }));
    // one <queries> block: added to the one another plugin made, if there is one
    const first = manifest.queries?.[0];
    if (first) first.intent = [...(first.intent ?? []), ...intents];
    else manifest.queries = [{ intent: intents }];
    return c;
  });

module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'pro') return config;
  const ink = '#101814';
  // The taximeter of Tarvuz Pro counts a trip with the screen off: Android allows that to a foreground service with a
  // visible notification. Only Pro gets it; the clients' app keeps asking for the location while it is open, as before.
  const plugins = (config.plugins ?? []).map((p) =>
    Array.isArray(p) && p[0] === 'expo-location' ? [p[0], { ...p[1], isAndroidForegroundServiceEnabled: true }] : p,
  );
  // A courier's offer rings with its own long sound (the same file as in the separate Tarvuz Kuryer app).
  plugins.push(['expo-notifications', { color: '#0F4D2E', sounds: ['./assets/offer_alert_long.wav'] }]);
  const permissions = [...new Set([...(config.android?.permissions ?? []), 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_LOCATION', 'POST_NOTIFICATIONS', 'WAKE_LOCK'])];
  return withNavigatorQueries({
    ...config,
    name: 'Tarvuz Pro',
    slug: 'tarvuz-pro',
    scheme: 'tarvuzpro',
    icon: './assets/pro-icon.png',
    splash: { ...config.splash, image: './assets/pro-splash.png', backgroundColor: ink },
    ios: { ...config.ios, bundleIdentifier: 'uz.tarvuz.pro', icon: './assets/pro-icon.png' },
    plugins,
    android: { ...config.android, permissions, package: 'uz.tarvuz.pro', icon: './assets/pro-icon.png', adaptiveIcon: { foregroundImage: './assets/pro-adaptive-fg.png', backgroundColor: ink } },
    extra: { ...config.extra, variant: 'pro' },
  });
};
