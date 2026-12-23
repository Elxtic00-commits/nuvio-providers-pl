'use strict';

const assert = require('assert');
const {
  unpackAllPacker,
  base64Decode,
  xorDecode,
  extractStreamUrlFromText,
} = require('../src/shared/resolvers/unpacker');
const { withTimeout, runWithConcurrency } = require('../src/shared/resolvers/utils');
const { tryDecodeVeevConfig } = require('../src/shared/resolvers/veev');

async function runUnitTests() {
  console.log('=== 1. Testy jednostkowe resolverów (P.A.C.K.E.R., Base64/XOR, timeout, concurrency) ===');

  // 1a. P.A.C.K.E.R. unpacker bez eval()
  const packedSample =
    "eval(function(p,a,c,k,e,d){e=function(c){return c.toString(36)};if(!''.replace(/^/,String)){while(c--){d[c.toString(a)]=k[c]||c.toString(a)}k=[function(e){return d[e]}];e=function(){return'\\\\w+'};c=1};while(c--){if(k[c]){p=p.replace(new RegExp('\\\\b'+e(c)+'\\\\b','g'),k[c])}}return p}('0({1:\"2://3.4/5/6.7\"});',8,8,'jwplayer|file|https|cdn|example|hls|master|m3u8'.split('|'),0,{}))";
  const unpacked = unpackAllPacker(packedSample);
  assert.strictEqual(unpacked.length, 1);
  assert.strictEqual(extractStreamUrlFromText(unpacked[0]), 'https://cdn.example/hls/master.m3u8');
  console.log('[PASS] P.A.C.K.E.R. unpacker (bez eval()) poprawnie rozpakował .m3u8');

  // 1b. Base64 + XOR decoder
  const plainUrl = 'https://video.example.test/stream/play.mp4';
  const key = 'k3y';
  const xored = xorDecode(plainUrl, key);
  const b64 = Buffer.from(xored, 'latin1').toString('base64');
  assert.strictEqual(xorDecode(base64Decode(b64), key), plainUrl);
  assert.strictEqual(tryDecodeVeevConfig(`{"data":"${b64}","key":"${key}"}`), plainUrl);
  console.log('[PASS] Base64 + XOR decoder poprawnie zdekodował konfigurację playera');

  // 1c. Hard timeout via Promise.race
  const slow = new Promise((resolve) => setTimeout(() => resolve('late'), 500));
  const timedOut = await withTimeout(slow, 40);
  assert.strictEqual(timedOut, null);
  console.log('[PASS] Twardy timeout (Promise.race) przerywa wiszące zapytania');

  // 1d. Concurrency limit
  let active = 0;
  let maxActive = 0;
  const items = [1, 2, 3, 4, 5, 6, 7, 8];
  const out = await runWithConcurrency(items, 4, async (x) => {
    active += 1;
    if (active > maxActive) maxActive = active;
    await new Promise((r) => setTimeout(r, 20));
    active -= 1;
    return x * 2;
  });
  assert.ok(maxActive <= 4, `Przekroczono limit współbieżności: ${maxActive}`);
  assert.deepStrictEqual(out, [2, 4, 6, 8, 10, 12, 14, 16]);
  console.log(`[PASS] Limit współbieżności zachowany (maxActive=${maxActive} <= 4)\n`);
}

async function runLiveBundleTest() {
  console.log('=== 2. Test live zbudowanego bundla providers/obejrzyjto.js dla "From" S02E08 ===');
  const plugin = require('../providers/obejrzyjto.js');
  assert.strictEqual(typeof plugin.getStreams, 'function');

  const t0 = Date.now();
  const streams = await plugin.getStreams('124364', 'tv', 2, 8);
  const elapsed = Date.now() - t0;

  console.log(`Czas wykonania getStreams("124364", "tv", 2, 8): ${elapsed} ms`);
  console.log(JSON.stringify(streams, null, 2));

  assert.ok(Array.isArray(streams) && streams.length > 0, 'Oczekiwano co najmniej 1 działającego strumienia');

  // Weryfikacja, że zwrócony URL .m3u8 faktycznie odpowiada HTTP 200 z przekazanymi nagłówkami
  const primary = streams[0];
  const res = await fetch(primary.url, { headers: primary.headers });
  const body = await res.text();
  assert.strictEqual(res.status, 200, `Oczekiwano HTTP 200 dla ${primary.url}, otrzymano ${res.status}`);
  assert.ok(body.includes('#EXTM3U'), 'Odpowiedź nie jest prawidłową playlistą HLS (#EXTM3U)');
  console.log(`[PASS] Strumień główny zweryfikowany live (HTTP 200, #EXTM3U, ${body.length} B): ${primary.url}`);
}

async function main() {
  await runUnitTests();
  await runLiveBundleTest();
  console.log('\n=== SUMMARY: ALL STAGE 4 TESTS PASSED ===');
}

main().catch((err) => {
  console.error('\n[FAIL]', err);
  process.exit(1);
});
