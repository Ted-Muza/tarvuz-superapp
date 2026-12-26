/**
 * Push for the build: writes google-services.json from the repository's secret GOOGLE_SERVICES_JSON.
 *
 * The secret holds the file Firebase gives for the project (Firebase console → Project settings → Your apps →
 * google-services.json). It must have this build's app in it: uz.tarvuz.pro for Tarvuz Pro. With the file in place
 * app.config.js builds the app with Firebase and the app can receive pushes; without it the build is made as before,
 * with no push (the courier's shift rings by itself, the taxi rings by its own service).
 *
 * Nothing of the file's contents is printed.
 */
const fs = require('fs');
const path = require('path');

const target = path.join(__dirname, '..', 'google-services.json');
const wanted = process.env.APP_VARIANT === 'pro' ? 'uz.tarvuz.pro' : 'uz.tarvuz.app';
const raw = (process.env.GOOGLE_SERVICES_JSON || '').trim();

/** Said in the log and as a note on the run (GitHub shows notes on the run's page), so it is seen without opening the log. */
function say(text) {
  console.log(text);
  if (process.env.GITHUB_ACTIONS) console.log(`::notice title=Push::${text.replace(/\r?\n/g, ' ')}`);
}

function without(reason) {
  if (fs.existsSync(target)) fs.unlinkSync(target);
  say(`Push: OFF for this build — ${reason}`);
}

if (!raw) {
  without('the secret GOOGLE_SERVICES_JSON is not set');
} else {
  let parsed = null;
  try {
    // the secret may hold the file as it is, or its base64
    parsed = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  } catch {
    parsed = null;
  }
  const packages = (parsed?.client ?? []).map((c) => c?.client_info?.android_client_info?.package_name).filter(Boolean);
  if (!parsed) without('the secret GOOGLE_SERVICES_JSON is not a google-services.json file');
  else if (!packages.includes(wanted)) without(`the file has no app ${wanted} (it has: ${packages.join(', ') || 'none'}). Add the Android app ${wanted} in the Firebase console and put the new file into the secret`);
  else {
    fs.writeFileSync(target, JSON.stringify(parsed));
    say(`Push: ON for this build — Firebase project ${parsed.project_info?.project_id ?? '?'}, app ${wanted}`);
  }
}
