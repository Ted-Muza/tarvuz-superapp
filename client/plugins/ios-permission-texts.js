// Puts the permission texts of app.json (ios.infoPlist) back into Info.plist after every other plugin has run. A plugin option set
// to `false` (expo-image-picker's cameraPermission in the partner app, meant for Android) deletes the text on iOS too, while the
// library still mentions the camera there - Apple refuses such a build (ITMS-90683).
const { withInfoPlist } = require(require.resolve('expo/config-plugins', { paths: [process.cwd()] }));

module.exports = (config) => {
  const texts = Object.entries(config.ios?.infoPlist ?? {}).filter(([key]) => /UsageDescription$/.test(key));
  return withInfoPlist(config, (c) => {
    for (const [key, text] of texts) c.modResults[key] = text;
    return c;
  });
};
