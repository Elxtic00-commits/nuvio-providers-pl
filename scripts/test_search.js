'use strict';

const assert = require('assert');
const { getTmdbMeta } = require('../src/shared/tmdb');
const {
  fetchEmbeds,
  pickBestMatch,
  parseVideosList,
  normalizeTitle,
} = require('../src/obejrzyjto/search');

function runPureUnitTests() {
  console.log('=== 1. Testy jednostkowe (logika dopasowania i parsowania) ===');

  // 1a. Weryfikacja roku: nie myli tytułów o tej samej nazwie z innego roku
  const candidates = [
    { id: 10, name: 'Stamtąd', year: 2015, is_series: true, model_type: 'title' },
    { id: 20, name: 'Stamtąd', year: 2022, is_series: true, model_type: 'title' },
    { id: 30, name: 'Stamtąd', year: 2022, is_series: false, model_type: 'title' },
  ];
  const matched = pickBestMatch(candidates, {
    tmdbId: '999999',
    mediaType: 'tv',
    plTitle: 'Stamtąd',
    originalTitle: 'From',
    year: 2022,
  });
  assert.strictEqual(matched.id, 20, 'Powinien dopasować serial z 2022, a nie film ani inny rok');

  const noMatchWrongYear = pickBestMatch(
    [{ id: 10, name: 'Minuta ciszy', year: 2005, is_series: true, model_type: 'title' }],
    { tmdbId: '137932', mediaType: 'tv', plTitle: 'Minuta ciszy', originalTitle: 'Minuta ciszy', year: 2022 }
  );
  assert.strictEqual(noMatchWrongYear, null, 'Nie powinien dopasować tytułu z innego roku');

  // 1b. Parsowanie rozdzielczości, hosterów i wersji językowych + odrzucanie trailerów
  const parsed = parseVideosList([
    { name: 'Vidneo Lektor', category: 'full', quality: '1080p', language: 'pl', src: 'https://vidneo.cc/e/abc' },
    { name: 'Vidneo Napisy PL (AI)', category: 'full', quality: '720p', language: 'pl', src: 'https://vidneo.cc/e/def' },
    { name: 'Vidneo Dubbing', category: 'full', quality: '', language: 'pl', src: 'https://vidneo.cc/e/ghi-1080p' },
    { name: 'Filemoon', category: 'full', quality: '1080p', language: 'pl', src: 'https://streamlyplayero.online/e/xyz/from-s02e08-multi' },
    { name: 'Zwiastun', category: 'trailer', quality: '1080p', language: 'pl', src: 'https://youtube.com/watch?v=123' },
  ]);
  assert.strictEqual(parsed.length, 4, 'Powinien odfiltrować trailer i zachować 4 pełne embedy');
  assert.strictEqual(parsed[0].language, 'Lektor');
  assert.strictEqual(parsed[0].hoster, 'Vidneo');
  assert.strictEqual(parsed[1].language, 'Napisy PL');
  assert.strictEqual(parsed[1].quality, '720p');
  assert.strictEqual(parsed[2].language, 'Dubbing');
  assert.strictEqual(parsed[2].quality, '1080p');
  assert.strictEqual(parsed[3].hoster, 'Streamlyplayero');
  assert.strictEqual(parsed[3].language, 'PL');

  assert.strictEqual(normalizeTitle('Stamtąd: Część 1'), 'stamtad czesc 1');
  console.log('[PASS] Wszystkie lokalne asercje dopasowania roku, typów i wersji językowych przeszły.\n');
}

async function runLiveIntegrationTests() {
  console.log('=== 2. Testy live: TMDB + obejrzyj.to fetchEmbeds() ===\n');

  // Test A: "From" / "Stamtąd" (2022) — TMDB ID 124364, S02E08
  console.log('--- Przypadek A: "From" / "Stamtąd" (tmdbId=124364, tv, S02E08) ---');
  const fromMeta = await getTmdbMeta('124364', 'tv');
  console.log('TMDB meta:', fromMeta);
  assert.strictEqual(fromMeta.plTitle, 'Stamtąd', 'Oczekiwano polskiego tytułu "Stamtąd"');
  assert.strictEqual(fromMeta.year, 2022, 'Oczekiwano roku 2022');

  const fromEmbeds = await fetchEmbeds('124364', 'tv', 2, 8);
  console.log(`Znalezione embedy (${fromEmbeds.length}):`);
  console.log(JSON.stringify(fromEmbeds, null, 2));

  assert.ok(Array.isArray(fromEmbeds), 'fetchEmbeds musi zwrócić tablicę');
  assert.ok(fromEmbeds.length > 0, 'Oczekiwano co najmniej 1 embeda dla "From" S02E08 na obejrzyj.to');
  for (const item of fromEmbeds) {
    assert.ok(/^https?:\/\//i.test(item.embedUrl), 'embedUrl musi być poprawnym URL');
    assert.ok(typeof item.hoster === 'string' && item.hoster.length > 0, 'hoster musi być niepusty');
    assert.ok(typeof item.quality === 'string' && item.quality.length > 0, 'quality musi być niepuste');
    assert.ok(typeof item.language === 'string' && item.language.length > 0, 'language musi być niepuste');
  }
  console.log('[PASS] "From" S02E08 zwrócił poprawną listę surowych embedów.\n');

  // Test B: "Minuta ciszy" (2022) — TMDB ID 137932, S01E01
  console.log('--- Przypadek B: "Minuta ciszy" (tmdbId=137932, tv, S01E01) ---');
  const minutaMeta = await getTmdbMeta('137932', 'tv');
  console.log('TMDB meta:', minutaMeta);
  assert.strictEqual(minutaMeta.plTitle, 'Minuta ciszy', 'Oczekiwano polskiego tytułu "Minuta ciszy"');
  assert.strictEqual(minutaMeta.year, 2022, 'Oczekiwano roku 2022');

  const minutaEmbeds = await fetchEmbeds('137932', 'tv', 1, 1);
  console.log(`Znalezione embedy (${minutaEmbeds.length}):`);
  console.log(JSON.stringify(minutaEmbeds, null, 2));

  assert.ok(Array.isArray(minutaEmbeds), 'fetchEmbeds musi zwrócić tablicę');
  console.log(
    '[PASS] "Minuta ciszy" S01E01: ' +
      (minutaEmbeds.length === 0
        ? 'zwrócono pustą tablicę [] (brak tytułu w katalogu obejrzyj.to, brak fałszywego dopasowania).'
        : `zwrócono ${minutaEmbeds.length} embedów.`)
  );
}

async function main() {
  runPureUnitTests();
  await runLiveIntegrationTests();
  console.log('\n=== SUMMARY: ALL STAGE 3 TESTS PASSED ===');
}

main().catch((err) => {
  console.error('\n[FAIL] Test failed:', err);
  process.exit(1);
});
