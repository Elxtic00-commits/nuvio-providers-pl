'use strict';

const { getTmdbMeta } = require('../shared/tmdb');

const BASE_URL = 'https://obejrzyj.to';
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const DEFAULT_HEADERS = {
  'User-Agent': USER_AGENT,
  'Accept-Language': 'pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

const POLISH_CHAR_MAP = {
  ą: 'a',
  ć: 'c',
  ę: 'e',
  ł: 'l',
  ń: 'n',
  ó: 'o',
  ś: 's',
  ź: 'z',
  ż: 'z',
  Ą: 'a',
  Ć: 'c',
  Ę: 'e',
  Ł: 'l',
  Ń: 'n',
  Ó: 'o',
  Ś: 's',
  Ź: 'z',
  Ż: 'z',
};

const HOSTER_DOMAIN_NAMES = {
  'vidneo.cc': 'Vidneo',
  'streamlyplayero.online': 'Streamlyplayero',
  'filemoon.sx': 'Filemoon',
  'filemoon.to': 'Filemoon',
  'bysekoze.com': 'Bysekoze',
  'doodstream.com': 'Doodstream',
  'luluvdo.com': 'Luluvdo',
  'savefiles.com': 'Savefiles',
  'veev.to': 'Veev',
  'voe.sx': 'Voe',
  'vidoza.net': 'Vidoza',
  'streamtape.com': 'Streamtape',
};

function stripDiacritics(str) {
  return String(str || '').replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
    return POLISH_CHAR_MAP[ch] || ch;
  });
}

function normalizeTitle(str) {
  return stripDiacritics(str)
    .toLowerCase()
    .replace(/['"`’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function slugify(str) {
  const slug = stripDiacritics(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || '-';
}

function extractDomain(urlStr) {
  const match = String(urlStr || '').match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i);
  return match ? match[1].toLowerCase() : '';
}

function extractBootstrapData(html) {
  if (typeof html !== 'string' || !html) return null;
  const match = html.match(/window\.bootstrapData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/i);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch (e) {
    return null;
  }
}

async function fetchHtml(url, timeoutMs) {
  const opts = {
    method: 'GET',
    headers: Object.assign({}, DEFAULT_HEADERS),
    redirect: 'follow',
  };
  let timer = null;
  if (typeof AbortController !== 'undefined' && timeoutMs > 0) {
    const ctrl = new AbortController();
    opts.signal = ctrl.signal;
    timer = setTimeout(function () {
      ctrl.abort();
    }, timeoutMs);
  }
  try {
    const res = await fetch(url, opts);
    if (!res.ok) return null;
    return await res.text();
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Dopasowuje najlepszy kandydat z listy wyników wyszukiwania obejrzyj.to:
 * 1. Zgodność mediaType (is_series)
 * 2. Priorytet 1: dokładne dopasowanie tmdb_id
 * 3. Priorytet 2: dopasowanie znormalizowanego tytułu + weryfikacja roku (±1 rok)
 */
function pickBestMatch(results, criteria) {
  if (!Array.isArray(results) || results.length === 0) return null;

  const expectSeries = criteria.mediaType === 'tv';
  const targetTmdbId = criteria.tmdbId ? String(criteria.tmdbId) : '';
  const targetYear = criteria.year ? Number(criteria.year) : null;

  const targetTitles = [];
  if (criteria.plTitle) targetTitles.push(normalizeTitle(criteria.plTitle));
  if (criteria.originalTitle) {
    const normOrig = normalizeTitle(criteria.originalTitle);
    if (normOrig && targetTitles.indexOf(normOrig) === -1) {
      targetTitles.push(normOrig);
    }
  }
  if (criteria.altTitle) {
    const normAlt = normalizeTitle(criteria.altTitle);
    if (normAlt && targetTitles.indexOf(normAlt) === -1) {
      targetTitles.push(normAlt);
    }
  }

  const typed = results.filter(function (item) {
    if (!item || !item.id) return false;
    if (item.model_type && item.model_type !== 'title') return false;
    if (typeof item.is_series === 'boolean' && item.is_series !== expectSeries) return false;
    return true;
  });

  // 1. Dokładne dopasowanie po tmdb_id
  if (targetTmdbId) {
    const byTmdb = typed.find(function (item) {
      return item.tmdb_id !== undefined && item.tmdb_id !== null && String(item.tmdb_id) === targetTmdbId;
    });
    if (byTmdb) return byTmdb;
  }

  // 2. Dopasowanie po tytule + roku premiery (±1 rok, by uniknąć pomyłki między tytułami o tej samej nazwie)
  const exactTitleMatches = typed.filter(function (item) {
    const itemName = normalizeTitle(item.name);
    const itemOrig = normalizeTitle(item.original_title || '');
    return targetTitles.indexOf(itemName) !== -1 || (itemOrig && targetTitles.indexOf(itemOrig) !== -1);
  });

  if (exactTitleMatches.length > 0) {
    if (targetYear) {
      const exactYear = exactTitleMatches.find(function (item) {
        return item.year && Number(item.year) === targetYear;
      });
      if (exactYear) return exactYear;

      const nearYear = exactTitleMatches.find(function (item) {
        return item.year && Math.abs(Number(item.year) - targetYear) <= 1;
      });
      if (nearYear) return nearYear;

      // Jeżeli znany jest rok docelowy i żaden kandydat nie mieści się w ±1 rok — nie zgadujemy.
      return null;
    }
    return exactTitleMatches[0];
  }

  return null;
}

async function queryObejrzyjSearch(query) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];
  const url = `${BASE_URL}/search/${encodeURIComponent(trimmed)}`;
  const html = await fetchHtml(url, 10000);
  if (!html) return [];
  const bd = extractBootstrapData(html);
  const results = bd && bd.loaders && bd.loaders.searchPage && bd.loaders.searchPage.results;
  return Array.isArray(results) ? results : [];
}

/**
 * Wyszukuje tytuł w obejrzyj.to: najpierw po polskim tytule, fallback na tytuł oryginalny.
 */
async function searchTitle(meta) {
  const queries = [];
  if (meta.plTitle) queries.push(meta.plTitle);
  if (meta.originalTitle && normalizeTitle(meta.originalTitle) !== normalizeTitle(meta.plTitle || '')) {
    queries.push(meta.originalTitle);
  }
  if (meta.altTitle && queries.every(function (q) { return normalizeTitle(q) !== normalizeTitle(meta.altTitle); })) {
    queries.push(meta.altTitle);
  }

  for (let i = 0; i < queries.length; i++) {
    const results = await queryObejrzyjSearch(queries[i]);
    const match = pickBestMatch(results, meta);
    if (match) {
      return {
        id: match.id,
        name: match.name,
        slug: slugify(match.name),
        year: match.year || null,
        isSeries: Boolean(match.is_series),
        tmdbId: match.tmdb_id ? String(match.tmdb_id) : null,
        matchedQuery: queries[i],
      };
    }
  }

  return null;
}

function detectResolution(video) {
  const sources = [
    String(video.quality || ''),
    String(video.name || ''),
    String(video.src || ''),
  ];
  for (let i = 0; i < sources.length; i++) {
    const m = sources[i].match(/(2160p|4k|1080p|720p|480p|360p)/i);
    if (m) {
      const val = m[1].toLowerCase();
      return val === '4k' ? '2160p' : val;
    }
  }
  return 'HD';
}

function detectLanguageVersion(video) {
  const name = String(video.name || '');
  const src = String(video.src || '');
  const langField = String(video.language || '').toLowerCase();
  const combined = `${name} ${src}`;

  if (/\blektor\b/i.test(combined)) return 'Lektor';
  if (/\bdubbing\b|\bdub\b/i.test(combined)) return 'Dubbing';
  if (/\bnapisy\b|\bsub(?:s|titles)?\b/i.test(combined)) return 'Napisy PL';
  if (/\beng\b|\benglish\b/i.test(name) && !/\bpl\b|\bpol\b/i.test(name)) return 'ENG';
  if (langField === 'pl' || /\bpl\b|\bmulti\b/i.test(combined)) return 'PL';
  if (langField === 'en') return 'ENG';
  return 'PL';
}

function detectHosterName(video, domain) {
  if (domain && HOSTER_DOMAIN_NAMES[domain]) {
    return HOSTER_DOMAIN_NAMES[domain];
  }
  // Wyczyść oznaczenia wersji językowej i jakości z nazwy z serwisu (np. "Vidneo Napisy PL (AI)" -> "Vidneo")
  const cleaned = String(video.name || '')
    .replace(/\((?:ai|pl|en|eng|hd|sd)\)/gi, '')
    .replace(/\b(?:napisy|lektor|dubbing|dub|sub|subs|pl|eng|en|ai|1080p|720p|480p|4k)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned) return cleaned;

  if (domain) {
    const root = domain.split('.')[0];
    return root.charAt(0).toUpperCase() + root.slice(1);
  }
  return 'Unknown';
}

function parseVideosList(videos) {
  if (!Array.isArray(videos)) return [];
  const embeds = [];
  const seenUrls = {};

  for (let i = 0; i < videos.length; i++) {
    const v = videos[i];
    if (!v || typeof v.src !== 'string') continue;

    const embedUrl = v.src.trim();
    if (!/^https?:\/\//i.test(embedUrl)) continue;
    if (seenUrls[embedUrl]) continue;

    const category = String(v.category || '').toLowerCase();
    if (category === 'trailer' || category === 'clip' || category === 'teaser' || category === 'featurette') {
      continue;
    }

    const domain = extractDomain(embedUrl);
    if (/youtube\.com|youtu\.be|vimeo\.com/i.test(domain)) {
      continue;
    }

    seenUrls[embedUrl] = true;
    embeds.push({
      embedUrl,
      hoster: detectHosterName(v, domain),
      hosterDomain: domain,
      rawLabel: String(v.name || '').trim(),
      quality: detectResolution(v),
      language: detectLanguageVersion(v),
      source: 'obejrzyj.to',
    });
  }

  return embeds;
}

/**
 * Pobiera czystą listę surowych embedów dla tmdbId / mediaType / season / episode
 * (przed rozpakowaniem hosterów — Etap 3).
 */
async function fetchEmbeds(tmdbId, mediaType, season, episode, options) {
  const normalizedType = mediaType === 'movie' ? 'movie' : 'tv';
  const meta = await getTmdbMeta(tmdbId, normalizedType, options);

  if (!meta.plTitle && !meta.originalTitle) {
    return [];
  }

  const matched = await searchTitle(meta);
  if (!matched) {
    return [];
  }

  if (normalizedType === 'tv') {
    const sNum = parseInt(season, 10);
    const eNum = parseInt(episode, 10);
    if (!sNum || !eNum || sNum < 1 || eNum < 1) {
      return [];
    }

    const epUrl = `${BASE_URL}/titles/${matched.id}/${matched.slug}/season/${sNum}/episode/${eNum}`;
    const html = await fetchHtml(epUrl, 10000);
    if (!html) return [];

    const bd = extractBootstrapData(html);
    const epData = bd && bd.loaders && bd.loaders.episodePage && bd.loaders.episodePage.episode;
    if (!epData) return [];

    // Weryfikacja dokładnego numeru sezonu i odcinka
    if (Number(epData.season_number) !== sNum || Number(epData.episode_number) !== eNum) {
      return [];
    }

    return parseVideosList(epData.videos);
  }

  const titleUrl = `${BASE_URL}/titles/${matched.id}/${matched.slug}`;
  const html = await fetchHtml(titleUrl, 10000);
  if (!html) return [];

  const bd = extractBootstrapData(html);
  const titleData = bd && bd.loaders && bd.loaders.titlePage && bd.loaders.titlePage.title;
  if (!titleData) return [];

  return parseVideosList(titleData.videos);
}

module.exports = {
  fetchEmbeds,
  searchTitle,
  pickBestMatch,
  parseVideosList,
  extractBootstrapData,
  normalizeTitle,
  slugify,
};
