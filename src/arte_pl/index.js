'use strict';

const { getTmdbMeta } = require('../shared/tmdb');

const EMAC_SEARCH_API = 'https://api.arte.tv/api/emac/v4/pl/web/pages/SEARCH/';
const PLAYER_API_BASE = 'https://api.arte.tv/api/player/v2/config';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const POLISH_CHAR_MAP = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z',
  Ą: 'a', Ć: 'c', Ę: 'e', Ł: 'l', Ń: 'n', Ó: 'o', Ś: 's', Ź: 'z', Ż: 'z',
};

const NUMBER_WORDS = {
  one: '1', un: '1', une: '1', jeden: '1', jedna: '1', eins: '1',
  two: '2', deux: '2', dwa: '2', dwie: '2', zwei: '2',
  three: '3', trois: '3', trzy: '3', drei: '3',
  four: '4', quatre: '4', cztery: '4', vier: '4',
  five: '5', cinq: '5', piec: '5', funf: '5',
};

function normalizeText(str) {
  return String(str || '')
    .replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
      return POLISH_CHAR_MAP[ch] || ch;
    })
    .toLowerCase()
    .replace(/['"`’„”«»]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map(function (w) {
      return NUMBER_WORDS[w] || w;
    })
    .join(' ');
}

async function fetchJson(url) {
  const opts = {
    method: 'GET',
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'pl-PL,pl;q=0.9,en;q=0.7',
      Accept: 'application/json',
    },
    redirect: 'follow',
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

async function searchArtePl(query) {
  const data = await fetchJson(`${EMAC_SEARCH_API}?query=${encodeURIComponent(query)}`);
  if (!data || !Array.isArray(data.zones)) return [];

  // Czytamy wyłącznie rzeczywiste wyniki wyszukiwania (strefa listing_SEARCH), bez polecanych ze strony głównej
  const searchZones = data.zones.filter(function (z) {
    return z && /search/i.test(String(z.code || ''));
  });

  const results = [];
  const seen = {};

  for (let i = 0; i < searchZones.length; i++) {
    const items = searchZones[i] && searchZones[i].content && searchZones[i].content.data;
    if (!Array.isArray(items)) continue;

    for (let j = 0; j < items.length; j++) {
      const item = items[j];
      if (!item || !item.programId || !item.title) continue;
      if (!/^\d{6}-\d{3}-[A-Z]$/.test(item.programId)) continue;
      if (seen[item.programId]) continue;
      seen[item.programId] = true;

      results.push({
        programId: item.programId,
        title: String(item.title),
        normTitle: normalizeText(item.title),
        kind: (item.kind && item.kind.code) || '',
      });
    }
  }

  return results;
}

function matchesArteTitle(normCandidate, targetTitles, mediaType, episode) {
  let matched = false;
  for (let i = 0; i < targetTitles.length; i++) {
    const t = targetTitles[i];
    if (!t || t.length < 3) continue;
    if (normCandidate === t) {
      matched = true;
      break;
    }
    if (
      (normCandidate.indexOf(`${t} `) === 0 || normCandidate.indexOf(` ${t}`) !== -1) &&
      (t.length >= 6 || normCandidate.length <= t.length + 10)
    ) {
      matched = true;
      break;
    }
  }
  if (!matched) return false;

  if (mediaType === 'tv' && episode) {
    const eNum = parseInt(episode, 10);
    if (eNum > 0) {
      const epRe = new RegExp(`(?:^|\\s)${eNum}(?:\\s|$)`);
      if (!epRe.test(normCandidate)) return false;
    }
  }
  return true;
}

function pickBestArteStream(streams) {
  if (!Array.isArray(streams) || streams.length === 0) return null;
  const hlsStreams = streams.filter(function (s) {
    return s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url) && /hls/i.test(String(s.protocol || ''));
  });
  const pool = hlsStreams.length > 0 ? hlsStreams : streams;

  const plStream = pool.find(function (s) {
    const versions = Array.isArray(s.versions) ? s.versions : [];
    return versions.some(function (v) {
      return /polsk|stpl|\bpl\b/i.test(String((v && (v.label || v.code || (v.eStat && v.eStat.ml5))) || ''));
    });
  });

  return plStream || pool[0] || null;
}

async function verifyMultilingualMatch(candidate, targetTitles, mediaType, episode) {
  if (matchesArteTitle(candidate.normTitle, targetTitles, mediaType, episode)) {
    return true;
  }
  // Sprawdź tytuł oryginalny/angielski/francuski tego samego programId w ARTE API
  const altLangs = ['en', 'fr', 'de'];
  for (let i = 0; i < altLangs.length; i++) {
    const cfg = await fetchJson(`${PLAYER_API_BASE}/${altLangs[i]}/${encodeURIComponent(candidate.programId)}`);
    const title = cfg && cfg.data && cfg.data.attributes && cfg.data.attributes.metadata && cfg.data.attributes.metadata.title;
    if (title && matchesArteTitle(normalizeText(title), targetTitles, mediaType, episode)) {
      return true;
    }
  }
  return false;
}

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const normalizedType = mediaType === 'movie' ? 'movie' : 'tv';
    const meta = await getTmdbMeta(tmdbId, normalizedType);

    const queries = [];
    const targetTitles = [];
    const rawTitles = [meta.plTitle, meta.originalTitle, meta.altTitle];
    for (let i = 0; i < rawTitles.length; i++) {
      const q = rawTitles[i];
      if (!q) continue;
      const norm = normalizeText(q);
      if (norm && targetTitles.indexOf(norm) === -1) {
        targetTitles.push(norm);
        queries.push(q);
      }
    }
    if (queries.length === 0) return [];

    const rawCandidates = [];
    const seenIds = {};
    for (let i = 0; i < queries.length && rawCandidates.length < 4; i++) {
      const hits = await searchArtePl(queries[i]);
      for (let j = 0; j < hits.length && rawCandidates.length < 4; j++) {
        const h = hits[j];
        if (seenIds[h.programId]) continue;
        seenIds[h.programId] = true;
        rawCandidates.push(h);
      }
    }

    if (rawCandidates.length === 0) return [];

    const verified = [];
    for (let i = 0; i < Math.min(rawCandidates.length, 3) && verified.length < 2; i++) {
      const ok = await verifyMultilingualMatch(rawCandidates[i], targetTitles, normalizedType, episode);
      if (ok) verified.push(rawCandidates[i]);
    }

    if (verified.length === 0) return [];

    const out = [];
    for (let i = 0; i < verified.length; i++) {
      const cfg = await fetchJson(`${PLAYER_API_BASE}/pl/${encodeURIComponent(verified[i].programId)}`);
      const attrs = cfg && cfg.data && cfg.data.attributes;
      if (!attrs || !Array.isArray(attrs.streams) || attrs.streams.length === 0) continue;

      const chosen = pickBestArteStream(attrs.streams);
      if (!chosen || !chosen.url) continue;

      out.push({
        name: 'ARTE.tv [Napisy PL]',
        title: '1080p • ARTE.tv • Napisy PL',
        url: chosen.url,
        quality: '1080p',
        headers: {
          'User-Agent': USER_AGENT,
          Referer: 'https://www.arte.tv/',
        },
      });
    }

    return out;
  } catch (e) {
    return [];
  }
}

module.exports = { getStreams };
