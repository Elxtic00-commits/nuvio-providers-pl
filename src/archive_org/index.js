'use strict';

const { getTmdbMeta } = require('../shared/tmdb');

const ARCHIVE_BASE = 'https://archive.org';
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const POLISH_CHAR_MAP = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z',
  Ą: 'a', Ć: 'c', Ę: 'e', Ł: 'l', Ń: 'n', Ó: 'o', Ś: 's', Ź: 'z', Ż: 'z',
};

function normalizeText(str) {
  return String(str || '')
    .replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
      return POLISH_CHAR_MAP[ch] || ch;
    })
    .toLowerCase()
    .replace(/['"`’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function fetchJson(url) {
  const opts = {
    method: 'GET',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
  };
  let timer = null;
  if (typeof AbortController !== 'undefined') {
    const ctrl = new AbortController();
    opts.signal = ctrl.signal;
    timer = setTimeout(function () {
      ctrl.abort();
    }, 8000);
  }
  try {
    const res = await fetch(url, opts);
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function qualityScore(q) {
  const s = String(q || '').toLowerCase();
  if (s.indexOf('2160') !== -1) return 2160;
  if (s.indexOf('1080') !== -1) return 1080;
  if (s.indexOf('720') !== -1) return 720;
  if (s.indexOf('480') !== -1) return 480;
  return 360;
}

function detectFileQuality(file, identifier) {
  const height = parseInt(file.height, 10);
  if (height >= 2000) return '2160p';
  if (height >= 1000) return '1080p';
  if (height >= 680) return '720p';
  if (height >= 440) return '480p';

  const combined = `${file.name || ''} ${identifier || ''}`;
  const m = combined.match(/(2160p|4k|1080p|720p|480p|360p)/i);
  if (m) {
    const v = m[1].toLowerCase();
    return v === '4k' ? '2160p' : v;
  }
  return '480p';
}

function matchesArchiveDoc(doc, targetTitles, targetYear) {
  if (!doc || !doc.identifier || !doc.title) return false;
  const norm = normalizeText(doc.title);

  // Odrzuć zwiastuny, recenzje, soundtracki i komentarze
  if (/\b(trailer|teaser|preview|promo|review|soundtrack|commentary|clip|rifftrax|mst3k)\b/i.test(norm)) {
    return false;
  }
  if (/trailer|teaser|promo/i.test(String(doc.identifier))) {
    return false;
  }

  let titleOk = false;
  for (let i = 0; i < targetTitles.length; i++) {
    const t = targetTitles[i];
    if (!t || t.length < 3) continue;
    if (norm === t || norm === `${t} ${targetYear || ''}`.trim()) {
      titleOk = true;
      break;
    }
    if (norm.indexOf(`${t} `) === 0 && /^(19\d{2}|20\d{2}|hd|1080p|720p|4k|full|restored|remastered|colorized|color|colour|dvd|bluray)\b/.test(norm.slice(t.length + 1))) {
      titleOk = true;
      break;
    }
  }
  if (!titleOk) return false;

  // Weryfikacja roku (Archive.org ma ogromną bazę filmów z różnych dekad)
  if (targetYear && doc.year) {
    const yMatch = String(doc.year).match(/(\d{4})/);
    if (yMatch && Math.abs(parseInt(yMatch[1], 10) - Number(targetYear)) > 2) {
      return false;
    }
  }

  return true;
}

function encodePathSegments(fileName) {
  return String(fileName || '')
    .split('/')
    .map(function (seg) {
      return encodeURIComponent(seg);
    })
    .join('/');
}

async function getStreams(tmdbId, mediaType) {
  try {
    // Internet Archive to głównie biblioteka pełnometrażowych filmów z domeny publicznej
    if (mediaType !== 'movie') return [];

    const meta = await getTmdbMeta(tmdbId, 'movie');
    const searchTitle = meta.originalTitle || meta.plTitle;
    if (!searchTitle) return [];

    const targetTitles = [];
    [meta.originalTitle, meta.plTitle, meta.altTitle].forEach(function (t) {
      const n = normalizeText(t);
      if (n && targetTitles.indexOf(n) === -1) targetTitles.push(n);
    });

    const safeQuery = searchTitle.replace(/["\\]/g, ' ').trim();
    const q = `title:("${safeQuery}") AND mediatype:movies`;
    const searchUrl =
      `${ARCHIVE_BASE}/advancedsearch.php?q=${encodeURIComponent(q)}` +
      '&fl[]=identifier,title,year,downloads&sort[]=downloads+desc&rows=10&output=json';

    const data = await fetchJson(searchUrl);
    const docs = data && data.response && data.response.docs;
    if (!Array.isArray(docs) || docs.length === 0) return [];

    const matchedDocs = docs.filter(function (d) {
      return matchesArchiveDoc(d, targetTitles, meta.year);
    });
    if (matchedDocs.length === 0) return [];

    const streams = [];
    const seenUrls = {};

    for (let i = 0; i < Math.min(matchedDocs.length, 2); i++) {
      const doc = matchedDocs[i];
      const metaJson = await fetchJson(`${ARCHIVE_BASE}/metadata/${encodeURIComponent(doc.identifier)}`);
      const files = metaJson && metaJson.files;
      if (!Array.isArray(files)) continue;

      const mp4Files = files.filter(function (f) {
        if (!f || typeof f.name !== 'string') return false;
        if (!/\.mp4$/i.test(f.name)) return false;
        if (/trailer|sample|clip/i.test(f.name)) return false;
        const sizeBytes = parseInt(f.size, 10) || 0;
        // Wymagaj pełnego filmu (>= 50 MB)
        return sizeBytes >= 50 * 1024 * 1024;
      });

      if (mp4Files.length === 0) continue;

      // Wybierz najlepszy plik MP4 z danego wpisu (najpierw najwyższa rozdzielczość, potem rozmiar)
      mp4Files.sort(function (a, b) {
        const qa = qualityScore(detectFileQuality(a, doc.identifier));
        const qb = qualityScore(detectFileQuality(b, doc.identifier));
        if (qb !== qa) return qb - qa;
        return (parseInt(b.size, 10) || 0) - (parseInt(a.size, 10) || 0);
      });

      const bestFile = mp4Files[0];
      const quality = detectFileQuality(bestFile, doc.identifier);
      const url = `${ARCHIVE_BASE}/download/${encodeURIComponent(doc.identifier)}/${encodePathSegments(bestFile.name)}`;

      if (seenUrls[url]) continue;
      seenUrls[url] = true;

      streams.push({
        name: 'Archive.org [Public Domain]',
        title: `${quality} • Archive.org • EN`,
        url,
        quality,
        headers: {
          'User-Agent': USER_AGENT,
          Referer: `${ARCHIVE_BASE}/`,
        },
      });
    }

    streams.sort(function (a, b) {
      return qualityScore(b.quality) - qualityScore(a.quality);
    });

    return streams;
  } catch (e) {
    return [];
  }
}

module.exports = { getStreams };
