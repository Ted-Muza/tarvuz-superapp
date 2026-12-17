/**
 * One code base, two apps. `APP_VARIANT=pro` builds Tarvuz Pro — the app of the executors (masters, freight drivers,
 * machinery owners, intercity drivers): its own package, name and icon, and its home is the executor screen (app/pro).
 * Without the variable this file changes nothing and the app is Tarvuz, exactly as app.json describes it.
 */
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'pro') return config;
  const ink = '#101814';
  return {
    ...config,
    name: 'Tarvuz Pro',
    slug: 'tarvuz-pro',
    scheme: 'tarvuzpro',
    icon: './assets/pro-icon.png',
    splash: { ...config.splash, image: './assets/pro-splash.png', backgroundColor: ink },
    ios: { ...config.ios, bundleIdentifier: 'uz.tarvuz.pro', icon: './assets/pro-icon.png' },
    android: { ...config.android, package: 'uz.tarvuz.pro', icon: './assets/pro-icon.png', adaptiveIcon: { foregroundImage: './assets/pro-adaptive-fg.png', backgroundColor: ink } },
    extra: { ...config.extra, variant: 'pro' },
  };
};
