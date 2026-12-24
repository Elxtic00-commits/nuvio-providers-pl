'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT_DIR, 'manifest.json');
const PROVIDERS_DIR = path.join(ROOT_DIR, 'providers');

const VALID_MEDIA_TYPES = new Set(['movie', 'tv', 'anime']);
const FORBIDDEN_MODULES = [
  'assert',
  'buffer',
  'child_process',
  'cluster',
  'crypto',
  'dgram',
  'dns',
  'events',
  'fs',
  'http',
  'http2',
  'https',
  'module',
  'net',
  'os',
  'path',
  'process',
  'querystring',
  'readline',
  'stream',
  'tls',
  'tty',
  'url',
  'util',
  'vm',
  'worker_threads',
  'zlib',
  'node-forge',
  'jsdom',
  'puppeteer',
  'playwright',
];

const MAX_BUNDLE_BYTES_WARN = 500 * 1024; // 500 KB
const MAX_BUNDLE_BYTES_FAIL = 2 * 1024 * 1024; // 2 MB
const MAX_RUNTIME_WARN_MS = 10000; // 10 sekund
const STREAM_PROBE_TIMEOUT_MS = 10000;

const VALID_STREAM_CONTENT_TYPES = [
  'application/vnd.apple.mpegurl',
  'application/x-mpegurl',
  'application/dash+xml',
  'audio/mpegurl',
  'video/mp4',
  'video/mp2t',
  'video/webm',
];

let failures = 0;
let warnings = 0;

function pass(message) {
  console.log(`[PASS] ${message}`);
}

function warn(message) {
  warnings += 1;
  console.warn(`[WARN] ${message}`);
}

function fail(message) {
  failures += 1;
  console.error(`[FAIL] ${message}`);
}

function checkManifest() {
  console.log('=== 0. Walidacja manifest.json ===');

  if (!fs.existsSync(MANIFEST_PATH)) {
    fail('Brak pliku manifest.json');
    return [];
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    pass('manifest.json zawiera poprawny JSON');
  } catch (err) {
    fail(`Błąd parsowania manifest.json: ${err.message}`);
    return [];
  }

  const scrapers = Array.isArray(manifest) ? manifest : manifest && manifest.scrapers;
  if (!Array.isArray(scrapers) || scrapers.length === 0) {
    fail('manifest.json musi zawierać niepustą tablicę "scrapers"');
    return [];
  }

  const seenIds = new Set();
  for (let i = 0; i < scrapers.length; i++) {
    const entry = scrapers[i];
    const label = `scrapers[${i}]${entry && entry.id ? ` (${entry.id})` : ''}`;

    if (typeof entry !== 'object' || entry === null) {
      fail(`${label} musi być obiektem`);
      continue;
    }
    if (typeof entry.id !== 'string' || entry.id.trim() === '') {
      fail(`${label} brak poprawnego pola "id"`);
    } else if (seenIds.has(entry.id)) {
      fail(`${label} zduplikowane "id": ${entry.id}`);
    } else {
      seenIds.add(entry.id);
    }

    if (typeof entry.name !== 'string' || entry.name.trim() === '') {
      fail(`${label} brak poprawnego pola "name"`);
    }

    if (typeof entry.filename !== 'string' || entry.filename.trim() === '') {
      fail(`${label} brak poprawnego pola "filename"`);
    } else {
      const targetPath = path.join(ROOT_DIR, entry.filename);
      if (!fs.existsSync(targetPath)) {
        fail(`${label} wskazuje na nieistniejący plik: ${entry.filename}`);
      } else {
        pass(`${label} wskazuje na zbudowany bundle: ${entry.filename}`);
      }
    }

    if (
      !Array.isArray(entry.supportedTypes) ||
      entry.supportedTypes.length === 0 ||
      !entry.supportedTypes.every((t) => typeof t === 'string' && VALID_MEDIA_TYPES.has(t))
    ) {
      fail(`${label} niepoprawne pole "supportedTypes"`);
    }

    if (typeof entry.enabled !== 'boolean') {
      fail(`${label} pole "enabled" musi być typu boolean`);
    }
  }

  return scrapers;
}

/**
 * Kontrola 1: Audyt statyczny Hermes (brak async/await, brak eval(, brak modułów Node.js, kontrola rozmiaru).
 */
function runStaticHermesAudit(filePath) {
  const relPath = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
  const code = fs.readFileSync(filePath, 'utf8');
  const bytes = Buffer.byteLength(code, 'utf8');
  const sizeKb = (bytes / 1024).toFixed(2);
  const lines = code.split(/\r?\n/);

  if (bytes === 0) {
    fail(`${relPath} jest pusty (0 B)`);
  } else if (bytes > MAX_BUNDLE_BYTES_FAIL) {
    fail(`${relPath} przekracza maksymalny rozmiar bundla (${sizeKb} KB > 2048 KB)`);
  } else if (bytes > MAX_BUNDLE_BYTES_WARN) {
    warn(`${relPath} ma duży rozmiar bundla (${sizeKb} KB > 500 KB)`);
  } else {
    pass(`${relPath} rozmiar bundla OK (${sizeKb} KB)`);
  }

  const asyncHits = [];
  const awaitHits = [];
  const evalHits = [];
  const requireHits = [];

  const requireRegex = new RegExp(
    `require\\s*\\(\\s*['"](?:node:)?(${FORBIDDEN_MODULES.join('|')})(?:/[^'"]*)?['"]\\s*\\)`,
    'g'
  );

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    if (/\basync\s/.test(line)) asyncHits.push(lineNo);
    if (/\bawait\s/.test(line)) awaitHits.push(lineNo);
    if (/\beval\s*\(/.test(line)) evalHits.push(lineNo);
    const matches = line.match(requireRegex);
    if (matches) requireHits.push({ lineNo, matches });
  });

  if (asyncHits.length > 0) {
    fail(`${relPath} zawiera zakazane słowo kluczowe "async " (linie: ${asyncHits.join(', ')})`);
  } else {
    pass(`${relPath} brak składni "async "`);
  }

  if (awaitHits.length > 0) {
    fail(`${relPath} zawiera zakazane słowo kluczowe "await " (linie: ${awaitHits.join(', ')})`);
  } else {
    pass(`${relPath} brak składni "await "`);
  }

  if (evalHits.length > 0) {
    fail(`${relPath} zawiera zakazane wywołanie "eval(" (linie: ${evalHits.join(', ')})`);
  } else {
    pass(`${relPath} brak wywołań "eval("`);
  }

  if (requireHits.length > 0) {
    const detail = requireHits.map((h) => `L${h.lineNo}: ${h.matches.join(', ')}`).join('; ');
    fail(`${relPath} zawiera zakazane moduły Node.js: ${detail}`);
  } else {
    pass(`${relPath} brak modułów Node.js (fs/crypto/http/https/...)`);
  }
}

function validateStreamObject(stream, index, contextLabel) {
  const prefix = `${contextLabel} -> stream[${index}]`;
  let ok = true;

  if (typeof stream !== 'object' || stream === null || Array.isArray(stream)) {
    fail(`${prefix} musi być obiektem`);
    return false;
  }
  if (typeof stream.name !== 'string' || stream.name.trim() === '') {
    fail(`${prefix}.name musi być niepustym stringiem`);
    ok = false;
  }
  if (typeof stream.title !== 'string' || stream.title.trim() === '') {
    fail(`${prefix}.title musi być niepustym stringiem`);
    ok = false;
  }
  if (typeof stream.url !== 'string' || !/^https?:\/\/\S+$/i.test(stream.url)) {
    fail(`${prefix}.url musi być poprawnym adresem http(s)`);
    ok = false;
  }
  if (typeof stream.quality !== 'string' || stream.quality.trim() === '') {
    fail(`${prefix}.quality musi być niepustym stringiem`);
    ok = false;
  }
  if (stream.headers !== undefined) {
    if (typeof stream.headers !== 'object' || stream.headers === null || Array.isArray(stream.headers)) {
      fail(`${prefix}.headers musi być płaskim obiektem`);
      ok = false;
    } else {
      for (const [k, v] of Object.entries(stream.headers)) {
        if (typeof k !== 'string' || typeof v !== 'string') {
          fail(`${prefix}.headers["${k}"] musi być stringiem`);
          ok = false;
        }
      }
    }
  }

  return ok;
}

const PROVIDER_EXTRA_CASES = {
  'providers/cda.js': [{ name: 'Kiler-ów 2-óch (1999)', args: ['38872', 'movie'] }],
  'providers/docchi.js': [{ name: 'Chainsaw Man (S01E01)', args: ['114410', 'tv', 1, 1] }],
  'providers/tvp_vod.js': [{ name: 'Ranczo (S01E01)', args: ['33587', 'tv', 1, 1] }],
  'providers/arte_pl.js': [{ name: 'Dwie lub trzy rzeczy, które o niej wiem (1967)', args: ['8074', 'movie'] }],
  'providers/archive_org.js': [{ name: 'Night of the Living Dead (1968)', args: ['10331', 'movie'] }],
};

/**
 * Kontrola 2: Test funkcjonalny getStreams() dla "From" (S02E08), "Minuta ciszy" (S01E01) + dedykowany przypadek providera + pomiar czasu.
 */
async function runFunctionalTests(filePath) {
  const relPath = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
  const collectedStreams = [];

  delete require.cache[require.resolve(filePath)];
  let plugin;
  try {
    plugin = require(filePath);
  } catch (err) {
    fail(`${relPath} nie udało się załadować przez require(): ${err.message}`);
    return collectedStreams;
  }

  if (!plugin || typeof plugin.getStreams !== 'function') {
    fail(`${relPath} musi eksportować { getStreams }`);
    return collectedStreams;
  }
  pass(`${relPath} eksportuje funkcję getStreams(tmdbId, mediaType, season, episode)`);

  const cases = [
    {
      name: 'From (S02E08)',
      args: ['124364', 'tv', 2, 8],
    },
    {
      name: 'Minuta ciszy (S01E01)',
      args: ['137932', 'tv', 1, 1],
    },
    ...(PROVIDER_EXTRA_CASES[relPath] || []),
  ];

  let providerStreamsCount = 0;

  for (let tcIdx = 0; tcIdx < cases.length; tcIdx++) {
    if (tcIdx > 0) {
      await new Promise((r) => setTimeout(r, 400));
    }
    const tc = cases[tcIdx];
    const label = `${relPath} [${tc.name}]`;
    const startedAt = Date.now();

    let promise;
    try {
      promise = plugin.getStreams(...tc.args);
    } catch (err) {
      fail(`${label} rzucił synchroniczny wyjątek: ${err.message}`);
      continue;
    }

    if (!promise || typeof promise.then !== 'function') {
      fail(`${label} nie zwrócił Promise`);
      continue;
    }

    let streams;
    try {
      streams = await promise;
    } catch (err) {
      fail(`${label} odrzucił Promise z błędem: ${err.message}`);
      continue;
    }

    const elapsedMs = Date.now() - startedAt;
    if (elapsedMs > MAX_RUNTIME_WARN_MS) {
      warn(`${label} przekroczył próg czasu wykonania: ${elapsedMs} ms (> ${MAX_RUNTIME_WARN_MS} ms)`);
    } else {
      pass(`${label} czas wykonania OK: ${elapsedMs} ms`);
    }

    if (!Array.isArray(streams)) {
      fail(`${label} nie zwrócił tablicy (${typeof streams})`);
      continue;
    }

    if (streams.length === 0) {
      pass(`${label} zwrócił poprawną pustą tablicę [] (brak tytułu w tym katalogu)`);
      continue;
    }

    let allValid = true;
    streams.forEach((s, idx) => {
      if (!validateStreamObject(s, idx, label)) {
        allValid = false;
      } else {
        providerStreamsCount += 1;
        collectedStreams.push({ provider: relPath, testCase: tc.name, stream: s });
      }
    });

    if (allValid) {
      pass(
        `${label} zwrócił ${streams.length} poprawny(ch) strumień(i) -> "${streams[0].name}" | "${streams[0].title}"`
      );
    }
  }

  if (providerStreamsCount === 0) {
    fail(`${relPath} nie zwrócił żadnego strumienia dla żadnego z tytułów testowych`);
  }

  return collectedStreams;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Kontrola 3: Weryfikacja żywotności każdego zwróconego URL-a z dokładnymi nagłówkami przekazywanymi do Nuvio.
 */
async function runStreamLivenessChecks(entries) {
  if (entries.length === 0) {
    fail('Brak strumieni do weryfikacji żywotności.');
    return;
  }

  const seen = new Set();
  for (const entry of entries) {
    const { provider, testCase, stream } = entry;
    const key = `${stream.url}|${JSON.stringify(stream.headers || {})}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const label = `${provider} [${testCase}] ${stream.title}`;
    const exactHeaders = Object.assign({}, stream.headers || {});

    // 1. Próba HEAD z dokładnymi nagłówkami z wtyczki
    let headOk = false;
    let headStatus = null;
    let headCt = '';
    try {
      const headRes = await fetchWithTimeout(
        stream.url,
        { method: 'HEAD', headers: exactHeaders, redirect: 'follow' },
        STREAM_PROBE_TIMEOUT_MS
      );
      headStatus = headRes.status;
      headCt = (headRes.headers.get('content-type') || '').toLowerCase();
      if (headStatus === 200 || headStatus === 206) {
        headOk = VALID_STREAM_CONTENT_TYPES.some((ct) => headCt.includes(ct));
      }
    } catch {
      // Fallback na GET z Range poniżej
    }

    // 2. Weryfikacja GET z Range: bytes=0-1024 (potwierdza też #EXTM3U w body dla HLS)
    try {
      const getHeaders = Object.assign({}, exactHeaders, { Range: 'bytes=0-1024' });
      const getRes = await fetchWithTimeout(
        stream.url,
        { method: 'GET', headers: getHeaders, redirect: 'follow' },
        STREAM_PROBE_TIMEOUT_MS
      );
      const status = getRes.status;
      const ct = (getRes.headers.get('content-type') || '').toLowerCase();
      const bodySample = await getRes.text();
      const hasExtM3u = bodySample.includes('#EXTM3U');
      const hasMpd = /<MPD[\s>]/i.test(bodySample);
      const hasValidCt = VALID_STREAM_CONTENT_TYPES.some((allowed) => ct.includes(allowed));

      if ((status === 200 || status === 206) && (hasValidCt || hasExtM3u || hasMpd)) {
        const formatTag = hasExtM3u ? '#EXTM3U=TAK' : hasMpd ? 'DASH-MPD=TAK' : 'MEDIA=TAK';
        pass(
          `${label} -> LIVE OK (HEAD=${headStatus ?? 'N/A'}, GET=${status}, Content-Type="${ct || '-'}", ${formatTag})`
        );
      } else if (headOk) {
        pass(
          `${label} -> LIVE OK przez HEAD (HEAD=${headStatus}, Content-Type="${headCt}")`
        );
      } else {
        fail(
          `${label} -> NIEŻYWY / NIEPOPRAWNY STREAM (HEAD=${headStatus ?? 'ERR'}, GET=${status}, Content-Type="${ct}", #EXTM3U=${hasExtM3u})`
        );
      }
    } catch (err) {
      if (headOk) {
        pass(`${label} -> LIVE OK przez HEAD (HEAD=${headStatus}, Content-Type="${headCt}")`);
      } else {
        fail(`${label} -> Błąd połączenia podczas testu żywotności: ${err.message}`);
      }
    }
  }
}

async function main() {
  console.log('==============================================================');
  console.log('  Nuvio Local Providers (PL) — Pełna walidacja (Etap 5)');
  console.log('==============================================================\n');

  const scrapers = checkManifest();

  if (!fs.existsSync(PROVIDERS_DIR)) {
    fail('Brak katalogu providers/ (uruchom najpierw "node build.js")');
  } else {
    const providerFiles = fs
      .readdirSync(PROVIDERS_DIR)
      .filter((f) => f.endsWith('.js'))
      .sort()
      .map((f) => path.join(PROVIDERS_DIR, f));

    if (providerFiles.length === 0) {
      fail('Brak plików .js w katalogu providers/ (uruchom "node build.js")');
    } else {
      // Sprawdź spójność manifest.json vs providers/*.js
      const manifestFilenames = new Set(scrapers.map((s) => s && s.filename));
      for (const filePath of providerFiles) {
        const rel = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
        if (!manifestFilenames.has(rel)) {
          warn(`${rel} istnieje w providers/, ale nie jest wpisany w manifest.json`);
        }
      }

      console.log('\n=== 1. Audyt statyczny Hermes (providers/*.js) ===');
      for (const filePath of providerFiles) {
        runStaticHermesAudit(filePath);
      }

      console.log('\n=== 2. Testy funkcjonalne getStreams() + pomiar czasu ===');
      const allStreams = [];
      for (const filePath of providerFiles) {
        const streams = await runFunctionalTests(filePath);
        allStreams.push(...streams);
      }

      console.log('\n=== 3. Weryfikacja żywotności zwróconych streamów ===');
      await runStreamLivenessChecks(allStreams);
    }
  }

  console.log('\n=== PODSUMOWANIE WALIDACJI ===');
  console.log(`Błędy: ${failures} | Ostrzeżenia: ${warnings}`);
  if (failures > 0) {
    console.error('WALIDACJA NIEUDANA.');
    process.exit(1);
  } else {
    console.log('WSZYSTKIE KONTROLE ZAKOŃCZONE POMYŚLNIE.');
  }
}

main().catch((err) => {
  console.error('Nieoczekiwany błąd w check_plugin.js:', err);
  process.exit(1);
});
