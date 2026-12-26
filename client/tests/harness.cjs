/**
 * What the checks in this folder share: a module of the app is compiled by the project's own TypeScript and run with
 * stand-ins for the phone's parts (storage, network, location), so the checks need no phone and no extra packages.
 */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const cache = new Map();
/** The JavaScript of a file under src/. */
function compile(file) {
  if (!cache.has(file)) {
    const source = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
    cache.set(file, ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText);
  }
  return cache.get(file);
}

/** A fresh copy of the module with `mocks` in place of what it imports. `globals`: names it sees instead of the real ones (Date). */
function load(file, mocks, globals = {}) {
  const module = { exports: {} };
  const names = Object.keys(globals);
  new Function('require', 'module', 'exports', ...names, compile(file))(
    (name) => {
      if (!(name in mocks)) throw new Error(`${file}: unexpected import ${name}`);
      return mocks[name];
    },
    module,
    module.exports,
    ...names.map((n) => globals[n]),
  );
  return module.exports;
}

/** A phone's storage that survives a "restart" (a new load of the modules) when the same map is passed again. */
function storage(disk = new Map()) {
  return {
    disk,
    module: {
      __esModule: true,
      default: {
        getItem: async (k) => (disk.has(k) ? disk.get(k) : null),
        setItem: async (k, v) => void disk.set(k, String(v)),
        removeItem: async (k) => void disk.delete(k),
      },
    },
  };
}

async function run(tests) {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`ok   ${name}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}\n     ${String(e && e.stack).split('\n').slice(0, 10).join('\n     ')}`);
    }
  }
  console.log(`${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
}

/** Metres between two points on the ground. */
function metres(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** The same numbers on every run (a small generator instead of Math.random). */
function noise(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296 - 0.5; // -0.5 … 0.5
  };
}

module.exports = { compile, load, storage, run, metres, noise };
