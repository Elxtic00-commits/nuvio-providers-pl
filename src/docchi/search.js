'use strict';

const { getTmdbMeta } = require('../shared/tmdb');

const API_BASE = 'https://api.docchi.pl/v1';
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const POLISH_CHAR_MAP = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z',
  Ą: 'a', Ć: 'c', Ę: 'e', Ł: 'l', Ń: 'n', Ó: 'o', Ś: 's', Ź: 'z', Ż: 'z',
};

const SUPPORTED_HOST_RE =
  /cda\.pl|vidara\.|vidmoly\.|voe\.|vidneo\.|pixeldrain\.|dood|d000d|ds2play|luluvdo\.|lulustream\.|luluvid\.|streamlyplayero\.|filemoon\./i;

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

function extractDomain(urlStr) {
  const m = String(urlStr || '').match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i);
  return m ? m[1].toLowerCase() : '';
}

function hosterDisplayName(hostingField, domain) {
  const h = String(hostingField || '').toLowerCase();
  if (h === 'cda' || /cda\.pl$/i.test(domain)) return 'CDA';
  if (/vidara/i.test(domain)) return 'Vidara';
  if (/vidmoly/i.test(domain)) return 'Vidmoly';
  if (/voe/i.test(domain)) return 'Voe';
  if (/vidneo/i.test(domain)) return 'Vidneo';
  if (/pixeldrain/i.test(domain)) return 'Pixeldrain';
  if (/dood|d000d|ds2play/i.test(domain)) return 'Doodstream';
  if (/lulu/i.test(domain)) return 'Luluvdo';
  if (/filemoon|streamlyplayero/i.test(domain)) return 'Streamlyplayero';
  return hostingField || domain || 'Stream';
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

function pickBestAnimeSeries(list, targetTitles, mediaType, season, episode) {
  if (!Array.isArray(list) || list.length === 0) return null;

  const sNum = mediaType === 'tv' ? parseInt(season, 10) || 1 : 1;
  const eNum = mediaType === 'tv' ? parseInt(episode, 10) || 1 : 1;

  let best = null;
  let bestScore = -1;

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || !item.slug) continue;

    const normTitle = normalizeText(item.title || '');
    const normEn = normalizeText(item.title_en || '');
    const combined = `${normTitle} ${normEn}`;

    // Odrzuć recapy/kompilacje
    if (/\b(recap|compilation|summary|special|ova|ona)\b/i.test(combined)) {
      continue;
    }

    let matchedBase = false;
    let exactBase = false;
    for (let j = 0; j < targetTitles.length; j++) {
      const t = targetTitles[j];
      if (!t) continue;
      if (normTitle === t || normEn === t || normTitle === `${t} tv` || normEn === `${t} tv`) {
        matchedBase = true;
        exactBase = true;
        break;
      }
      if (normTitle.indexOf(t) === 0 || normEn.indexOf(t) === 0) {
        matchedBase = true;
      }
    }
    if (!matchedBase) continue;

    let score = exactBase ? 100 : 50;

    if (mediaType === 'movie') {
      if (/\bmovie\b/i.test(combined) || Number(item.episodes) === 1) score += 30;
    } else {
      if (/\bmovie\b/i.test(combined)) continue;

      if (sNum === 1) {
        // Dla sezonu 1 unikaj wpisów "2nd season", "season 2", "final season" itd.
        if (/\b(season\s*[2-9]|[2-9](?:nd|rd|th)\s*season|part\s*[2-9]|final\s*season)\b/i.test(combined)) {
          continue;
        }
        if (exactBase) score += 40;
      } else {
        const sRe = new RegExp(`(?:season\\s*${sNum}|${sNum}(?:nd|rd|th)\\s*season|\\b${sNum}\\b)`, 'i');
        if (sRe.test(combined)) {
          score += 50;
        } else {
          continue;
        }
      }

      if (item.episodes && Number(item.episodes) >= eNum) {
        score += 10;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return best;
}

async function fetchEmbeds(tmdbId, mediaType, season, episode, options) {
  const normalizedType = mediaType === 'movie' ? 'movie' : 'tv';
  const meta = await getTmdbMeta(tmdbId, normalizedType, options);

  const queries = [];
  const targetTitles = [];
  const rawTitles = [meta.originalTitle, meta.plTitle, meta.altTitle];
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

  const eNum = normalizedType === 'tv' ? parseInt(episode, 10) : 1;
  if (!eNum || eNum < 1) return [];

  let matchedSeries = null;
  for (let i = 0; i < queries.length; i++) {
    const list = await fetchJson(`${API_BASE}/series/related/${encodeURIComponent(queries[i])}`);
    const match = pickBestAnimeSeries(list, targetTitles, normalizedType, season, eNum);
    if (match) {
      matchedSeries = match;
      break;
    }
  }

  if (!matchedSeries) return [];

  const players = await fetchJson(
    `${API_BASE}/episodes/find/${encodeURIComponent(matchedSeries.slug)}/${eNum}`
  );
  if (!Array.isArray(players) || players.length === 0) return [];

  const embeds = [];
  const seenUrls = {};

  for (let i = 0; i < players.length && embeds.length < 6; i++) {
    const p = players[i];
    if (!p || typeof p.player !== 'string') continue;
    // Pomiń odwrócone lustrzanie odtwarzacze (isInverted === "true")
    if (String(p.isInverted || '').toLowerCase() === 'true') continue;

    const url = p.player.trim();
    if (!/^https?:\/\//i.test(url) || seenUrls[url]) continue;

    const domain = extractDomain(url);
    if (!SUPPORTED_HOST_RE.test(domain)) continue;

    seenUrls[url] = true;
    embeds.push({
      embedUrl: url,
      hoster: hosterDisplayName(p.player_hosting, domain),
      hosterDomain: domain,
      quality: '1080p',
      language: 'Napisy PL',
      translator: p.translator_title || '',
      source: 'docchi.pl',
    });
  }

  return embeds;
}

module.exports = {
  fetchEmbeds,
  pickBestAnimeSeries,
};
