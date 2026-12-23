'use strict';

const { getTmdbMeta } = require('../shared/tmdb');

const BASE_URL = 'https://www.cda.pl';
// Desktopowy UA zapewnia pełną listę kart `.video-clip-wrapper` zamiast mobilnego m.cda.pl
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const POLISH_CHAR_MAP = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z',
  Ą: 'a', Ć: 'c', Ę: 'e', Ł: 'l', Ń: 'n', Ó: 'o', Ś: 's', Ź: 'z', Ż: 'z',
};

const HTML_ENTITIES = {
  '&amp;': '&',
  '&quot;': '"',
  '&#039;': "'",
  '&apos;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&oacute;': 'ó',
  '&Oacute;': 'Ó',
  '&nbsp;': ' ',
};

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&(?:amp|quot|#039|apos|lt|gt|oacute|Oacute|nbsp);/g, function (ent) {
      return HTML_ENTITIES[ent] || ent;
    })
    .replace(/&#(\d+);/g, function (_, code) {
      return String.fromCharCode(parseInt(code, 10));
    });
}

function stripDiacritics(str) {
  return String(str || '').replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
    return POLISH_CHAR_MAP[ch] || ch;
  });
}

function normalizeText(str) {
  return stripDiacritics(decodeHtmlEntities(str))
    .toLowerCase()
    .replace(/['"`’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function toCdaQuerySlug(str) {
  return stripDiacritics(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function pad2(n) {
  return n < 10 ? '0' + String(n) : String(n);
}

function parseDurationSeconds(timeStr) {
  const parts = String(timeStr || '').trim().split(':').map(function (p) {
    return parseInt(p, 10);
  });
  if (parts.some(isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function detectLanguage(title) {
  const t = String(title || '');
  if (/\blektor\b/i.test(t)) return 'Lektor';
  if (/\bdubbing\b|\bdub\b/i.test(t)) return 'Dubbing';
  if (/\bnapisy\b|\bsub\b/i.test(t)) return 'Napisy PL';
  return 'PL';
}

function parseCdaSearchCards(html) {
  if (typeof html !== 'string' || !html) return [];
  const cards = [];
  const parts = html.split('<div class="video-clip-wrapper">');

  for (let i = 1; i < parts.length; i++) {
    const endIdx = parts[i].indexOf('</label>');
    const chunk = endIdx >= 0 ? parts[i].slice(0, endIdx) : parts[i].slice(0, 1400);
    // Pomiń płatne materiały CDA Premium
    if (/flag-video-premium|premium-ico|\/vfilm"/i.test(chunk)) {
      continue;
    }

    const linkMatch = chunk.match(/<a[^>]+class="link-title-visit"[^>]+href="(\/video\/([a-z0-9]+))"[^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;

    const videoId = linkMatch[2];
    const title = decodeHtmlEntities(linkMatch[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    const timeMatch = chunk.match(/<span[^>]+class="timeElem"[^>]*>([^<]+)<\/span>/i);
    const qualityMatch = chunk.match(/<span[^>]+class="hd-ico-elem[^"]*"[^>]*>([^<]+)<\/span>/i);

    cards.push({
      videoId,
      embedUrl: `https://ebd.cda.pl/620x368/${videoId}`,
      title,
      normTitle: normalizeText(title),
      durationSec: parseDurationSeconds(timeMatch ? timeMatch[1] : ''),
      quality: qualityMatch ? qualityMatch[1].trim() : '720p',
      language: detectLanguage(title),
    });
  }

  return cards;
}

async function queryCdaSearch(queryText, onlyLong) {
  const slug = toCdaQuerySlug(queryText);
  if (!slug) return [];

  const durationParam = onlyLong ? '&d=long' : '';
  const url = `${BASE_URL}/video/show/${encodeURIComponent(slug)}/p1?s=best${durationParam}`;

  const opts = {
    method: 'GET',
    headers: {
      'User-Agent': DESKTOP_UA,
      'Accept-Language': 'pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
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
    if (!res.ok) return [];
    const html = await res.text();
    return parseCdaSearchCards(html);
  } catch (e) {
    return [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function matchesTitleCard(card, targetTitles, mediaType, year, season, episode) {
  // Odrzuć krótkie klipy/zwiastuny (filmy >= 45 min, seriale >= 15 min)
  const minDuration = mediaType === 'movie' ? 45 * 60 : 15 * 60;
  if (card.durationSec > 0 && card.durationSec < minDuration) {
    return false;
  }

  // Odrzuć zwiastuny / recenzje / soundtracki
  if (/\b(trailer|zwiastun|teaser|recenzja|making of|soundtrack|wywiad)\b/i.test(card.normTitle)) {
    return false;
  }

  // Sprawdź czy tytuł pasuje (jako osobne słowa na początku lub cała fraza)
  let titleMatched = false;
  for (let i = 0; i < targetTitles.length; i++) {
    const t = targetTitles[i];
    if (!t || t.length < 2) continue;
    const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`);
    if (re.test(card.normTitle)) {
      titleMatched = true;
      break;
    }
  }
  if (!titleMatched) return false;

  if (mediaType === 'movie') {
    // Jeśli tytuł filmu na CDA zawiera rok (np. 1999), zweryfikuj ±1 rok
    const yearMatch = card.normTitle.match(/\b(19\d{2}|20\d{2})\b/);
    if (yearMatch && year) {
      if (Math.abs(parseInt(yearMatch[1], 10) - Number(year)) > 1) {
        return false;
      }
    }
    return true;
  }

  // Dla seriali wymagaj dokładnego dopasowania sezonu i odcinka (np. s02e08, s02 e08, 2x08, sezon 2 odcinek 8)
  const sNum = parseInt(season, 10);
  const eNum = parseInt(episode, 10);
  if (!sNum || !eNum) return false;

  const sPad = pad2(sNum);
  const ePad = pad2(eNum);
  const epRegex = new RegExp(
    `(?:s0?${sNum}\\s*e0?${eNum}|${sNum}x0?${eNum}|sezon\\s*0?${sNum}\\s*(?:odc(?:inek)?\\s*)?0?${eNum}|s${sPad}e${ePad})(?:\\s|$)`,
    'i'
  );
  return epRegex.test(card.normTitle);
}

async function fetchEmbeds(tmdbId, mediaType, season, episode, options) {
  const normalizedType = mediaType === 'movie' ? 'movie' : 'tv';
  const meta = await getTmdbMeta(tmdbId, normalizedType, options);

  const targetTitles = [];
  const rawTitles = [meta.plTitle, meta.originalTitle, meta.altTitle];
  for (let i = 0; i < rawTitles.length; i++) {
    const n = normalizeText(rawTitles[i]);
    if (n && targetTitles.indexOf(n) === -1) {
      targetTitles.push(n);
    }
  }
  if (targetTitles.length === 0) return [];

  const queries = [];
  if (normalizedType === 'movie') {
    if (meta.plTitle) {
      queries.push(meta.year ? `${meta.plTitle} ${meta.year}` : meta.plTitle);
      if (meta.year) queries.push(meta.plTitle);
    }
    if (meta.originalTitle && normalizeText(meta.originalTitle) !== normalizeText(meta.plTitle || '')) {
      queries.push(meta.year ? `${meta.originalTitle} ${meta.year}` : meta.originalTitle);
    }
  } else {
    const sNum = parseInt(season, 10);
    const eNum = parseInt(episode, 10);
    if (!sNum || !eNum) return [];
    const code = `s${pad2(sNum)}e${pad2(eNum)}`;
    if (meta.plTitle) queries.push(`${meta.plTitle} ${code}`);
    if (meta.originalTitle && normalizeText(meta.originalTitle) !== normalizeText(meta.plTitle || '')) {
      queries.push(`${meta.originalTitle} ${code}`);
    }
  }

  const embeds = [];
  const seenIds = {};

  for (let i = 0; i < queries.length && embeds.length < 4; i++) {
    const cards = await queryCdaSearch(queries[i], normalizedType === 'movie');
    for (let j = 0; j < cards.length && embeds.length < 4; j++) {
      const card = cards[j];
      if (seenIds[card.videoId]) continue;
      if (!matchesTitleCard(card, targetTitles, normalizedType, meta.year, season, episode)) {
        continue;
      }
      seenIds[card.videoId] = true;
      embeds.push({
        embedUrl: card.embedUrl,
        hoster: 'CDA',
        hosterDomain: 'ebd.cda.pl',
        rawLabel: card.title,
        quality: card.quality,
        language: card.language,
        source: 'cda.pl',
      });
    }
  }

  return embeds;
}

module.exports = {
  fetchEmbeds,
  parseCdaSearchCards,
  matchesTitleCard,
};
