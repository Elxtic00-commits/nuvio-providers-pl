'use strict';

const DEFAULT_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const ELFHOSTED_BASE = 'https://tmdb.elfhosted.com';
const ELFHOSTED_PL_CONFIG = encodeURIComponent(JSON.stringify({ language: 'pl-PL' }));
const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';

function extractYear(value) {
  if (typeof value === 'number' && value >= 1880 && value <= 2100) {
    return value;
  }
  if (typeof value !== 'string') return null;
  const match = value.match(/(\d{4})/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  return year >= 1880 && year <= 2100 ? year : null;
}

function getConfiguredApiKey(explicitKey) {
  if (explicitKey && typeof explicitKey === 'string') return explicitKey.trim();
  if (typeof globalThis !== 'undefined' && typeof globalThis.TMDB_API_KEY === 'string' && globalThis.TMDB_API_KEY.trim()) {
    return globalThis.TMDB_API_KEY.trim();
  }
  if (typeof process !== 'undefined' && process && process.env && typeof process.env.TMDB_API_KEY === 'string' && process.env.TMDB_API_KEY.trim()) {
    return process.env.TMDB_API_KEY.trim();
  }
  return '';
}

async function fetchJson(url, headers, timeoutMs) {
  const fetchOptions = {
    method: 'GET',
    headers: Object.assign(
      {
        'User-Agent': DEFAULT_UA,
        Accept: 'application/json',
      },
      headers || {}
    ),
  };

  let timer = null;
  if (typeof AbortController !== 'undefined' && timeoutMs > 0) {
    const controller = new AbortController();
    fetchOptions.signal = controller.signal;
    timer = setTimeout(function () {
      controller.abort();
    }, timeoutMs);
  }

  try {
    const res = await fetch(url, fetchOptions);
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchFromTmdbApi(tmdbId, mediaType, apiKey) {
  const endpointType = mediaType === 'movie' ? 'movie' : 'tv';
  const url = `${TMDB_API_BASE}/${endpointType}/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&language=pl-PL`;
  const data = await fetchJson(url, null, 7000);
  if (!data || !data.id) return null;

  const plTitle = (data.title || data.name || '').trim() || null;
  const originalTitle = (data.original_title || data.original_name || '').trim() || null;
  const year = extractYear(data.release_date || data.first_air_date);

  return {
    tmdbId: String(tmdbId),
    mediaType: endpointType,
    plTitle,
    originalTitle,
    year,
    imdbId: data.imdb_id || null,
    source: 'tmdb-api',
  };
}

async function fetchFromElfhosted(tmdbId, mediaType) {
  const stremioType = mediaType === 'movie' ? 'movie' : 'series';
  const idPart = encodeURIComponent(`tmdb:${tmdbId}`);
  const plUrl = `${ELFHOSTED_BASE}/${ELFHOSTED_PL_CONFIG}/meta/${stremioType}/${idPart}.json`;
  const enUrl = `${ELFHOSTED_BASE}/meta/${stremioType}/${idPart}.json`;

  const results = await Promise.all([
    fetchJson(plUrl, null, 7000),
    fetchJson(enUrl, null, 7000),
  ]);

  const plMeta = results[0] && results[0].meta ? results[0].meta : null;
  const enMeta = results[1] && results[1].meta ? results[1].meta : null;

  if (!plMeta && !enMeta) return null;

  const plTitle = (plMeta && plMeta.name ? String(plMeta.name).trim() : '') || null;
  const enTitle = (enMeta && enMeta.name ? String(enMeta.name).trim() : '') || null;
  const country = (plMeta && plMeta.country) || (enMeta && enMeta.country) || '';
  const isPolishOrigin = /poland|polska/i.test(String(country));

  // Dla produkcji polskich tytułem oryginalnym jest tytuł polski; dla zagranicznych bierzemy tytuł EN/oryginalny.
  const originalTitle = isPolishOrigin ? (plTitle || enTitle) : (enTitle || plTitle);
  const altTitle = isPolishOrigin && enTitle && enTitle !== plTitle ? enTitle : null;
  const year = extractYear(
    (plMeta && (plMeta.releaseInfo || plMeta.year)) ||
      (enMeta && (enMeta.releaseInfo || enMeta.year))
  );
  const imdbId = (plMeta && plMeta.imdb_id) || (enMeta && enMeta.imdb_id) || null;

  return {
    tmdbId: String(tmdbId),
    mediaType: mediaType === 'movie' ? 'movie' : 'tv',
    plTitle: plTitle || originalTitle,
    originalTitle,
    altTitle,
    year,
    imdbId,
    source: 'tmdb-elfhosted',
  };
}

async function fetchFromWikidata(tmdbId, mediaType) {
  const prop = mediaType === 'movie' ? 'P4947' : 'P4983';
  const safeId = String(tmdbId).replace(/[^0-9]/g, '');
  if (!safeId) return null;

  const sparql =
    'SELECT ?plLabel ?enLabel ?origTitle ?pubDate ?startDate WHERE {' +
    ` ?item wdt:${prop} "${safeId}" .` +
    ' OPTIONAL { ?item rdfs:label ?plLabel . FILTER(LANG(?plLabel) = "pl") }' +
    ' OPTIONAL { ?item rdfs:label ?enLabel . FILTER(LANG(?enLabel) = "en") }' +
    ' OPTIONAL { ?item wdt:P1476 ?origTitle . }' +
    ' OPTIONAL { ?item wdt:P577 ?pubDate . }' +
    ' OPTIONAL { ?item wdt:P580 ?startDate . }' +
    ' } LIMIT 3';

  const url = `${WIKIDATA_SPARQL}?format=json&query=${encodeURIComponent(sparql)}`;
  const data = await fetchJson(
    url,
    {
      'User-Agent': 'NuvioLocalProvidersPL/1.0',
      Accept: 'application/sparql-results+json',
    },
    7000
  );

  const bindings = data && data.results && data.results.bindings;
  if (!Array.isArray(bindings) || bindings.length === 0) return null;

  const row = bindings[0];
  const plTitle = (row.plLabel && row.plLabel.value) || null;
  const originalTitle =
    (row.origTitle && row.origTitle.value) ||
    (row.enLabel && row.enLabel.value) ||
    plTitle;
  const year = extractYear(
    (row.startDate && row.startDate.value) || (row.pubDate && row.pubDate.value)
  );

  if (!plTitle && !originalTitle) return null;

  return {
    tmdbId: String(tmdbId),
    mediaType: mediaType === 'movie' ? 'movie' : 'tv',
    plTitle: plTitle || originalTitle,
    originalTitle: originalTitle || plTitle,
    year,
    imdbId: null,
    source: 'wikidata',
  };
}

/**
 * Pobiera metadane tytułu (polski tytuł, tytuł oryginalny, rok premiery) dla TMDB ID.
 * Kolejność źródeł:
 *   1. TMDB API v3 (jeśli skonfigurowano TMDB_API_KEY)
 *   2. Publiczny bezkluczowy endpoint metadanych TMDB (tmdb.elfhosted.com, pl-PL + en-US)
 *   3. Fallback na Wikidata SPARQL (P4947 / P4983)
 *   4. Bezpieczny fallback z polami null (nigdy nie rzuca nieobsłużonego wyjątku)
 */
async function getTmdbMeta(tmdbId, mediaType, options) {
  const normalizedType = mediaType === 'movie' ? 'movie' : 'tv';
  const idStr = String(tmdbId || '').trim();
  const opts = options || {};

  if (!idStr) {
    return {
      tmdbId: '',
      mediaType: normalizedType,
      plTitle: null,
      originalTitle: null,
      year: null,
      imdbId: null,
      source: 'fallback',
    };
  }

  const apiKey = getConfiguredApiKey(opts.apiKey);
  if (apiKey) {
    const fromApi = await fetchFromTmdbApi(idStr, normalizedType, apiKey);
    if (fromApi && (fromApi.plTitle || fromApi.originalTitle)) {
      return fromApi;
    }
  }

  const fromElf = await fetchFromElfhosted(idStr, normalizedType);
  if (fromElf && (fromElf.plTitle || fromElf.originalTitle)) {
    return fromElf;
  }

  const fromWiki = await fetchFromWikidata(idStr, normalizedType);
  if (fromWiki && (fromWiki.plTitle || fromWiki.originalTitle)) {
    return fromWiki;
  }

  return {
    tmdbId: idStr,
    mediaType: normalizedType,
    plTitle: opts.fallbackTitle || null,
    originalTitle: opts.fallbackOriginalTitle || opts.fallbackTitle || null,
    year: extractYear(opts.fallbackYear),
    imdbId: null,
    source: 'fallback',
  };
}

module.exports = {
  getTmdbMeta,
  extractYear,
};
