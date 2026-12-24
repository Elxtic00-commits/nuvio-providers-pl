'use strict';

const { getTmdbMeta } = require('../shared/tmdb');

const API_BASE = 'https://vod.tvp.pl/api/products';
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
      Referer: 'https://vod.tvp.pl/',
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

async function fetchText(url) {
  const opts = {
    method: 'GET',
    headers: {
      'User-Agent': USER_AGENT,
      Referer: 'https://vod.tvp.pl/',
    },
  };
  let timer = null;
  if (typeof AbortController !== 'undefined') {
    const ctrl = new AbortController();
    opts.signal = ctrl.signal;
    timer = setTimeout(function () {
      ctrl.abort();
    }, 7000);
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

function pickBestTvpItem(items, targetTitles, targetYear) {
  if (!Array.isArray(items) || items.length === 0) return null;

  let best = null;
  let bestScore = -1;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || !item.id || !item.title) continue;
    // Pomijamy płatne treści (tylko darmowa sekcja TVP VOD)
    if (item.payable === true) continue;

    const norm = normalizeText(item.title);
    let score = -1;

    for (let j = 0; j < targetTitles.length; j++) {
      const t = targetTitles[j];
      if (!t) continue;
      if (norm === t) {
        score = Math.max(score, 100);
      } else if (norm.indexOf(`${t} `) === 0 && norm.length <= t.length + 12) {
        score = Math.max(score, 60);
      }
    }
    if (score < 0) continue;

    // Weryfikacja roku, jeśli dostępny
    if (targetYear && item.year) {
      const diff = Math.abs(Number(item.year) - Number(targetYear));
      if (diff === 0) score += 25;
      else if (diff === 1) score += 10;
      else continue;
    }

    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return best;
}

function detectQualityFromHls(m3u8Text, uhdFlag) {
  if (uhdFlag) return '2160p';
  if (typeof m3u8Text !== 'string') return '1080p';
  const heights = [];
  const re = /RESOLUTION=\d+x(\d+)/gi;
  let m;
  while ((m = re.exec(m3u8Text)) !== null) {
    heights.push(parseInt(m[1], 10));
  }
  if (heights.length === 0) return '720p';
  const maxH = Math.max.apply(null, heights);
  if (maxH >= 2000) return '2160p';
  if (maxH >= 1000) return '1080p';
  if (maxH >= 680) return '720p';
  if (maxH >= 440) return '480p';
  return '360p';
}

async function resolveTvpPlaylist(productId, uhdFlag) {
  const playlist = await fetchJson(
    `${API_BASE}/${encodeURIComponent(productId)}/videos/playlist?platform=BROWSER&videoType=MOVIE`
  );
  if (!playlist || playlist.code || playlist.drm) return null;

  const hlsList = playlist.sources && playlist.sources.HLS;
  if (!Array.isArray(hlsList) || hlsList.length === 0 || !hlsList[0].src) {
    return null;
  }

  const hlsUrl = hlsList[0].src;
  // Weryfikacja, że strumień nie ma DRM (EXT-X-KEY / SAMPLE-AES) i odczyt maksymalnej rozdzielczości
  const m3u8Text = await fetchText(hlsUrl);
  if (!m3u8Text || m3u8Text.indexOf('#EXTM3U') === -1) return null;
  if (/EXT-X-KEY|SAMPLE-AES|widevine|fairplay/i.test(m3u8Text)) {
    return null;
  }

  const quality = detectQualityFromHls(m3u8Text, uhdFlag);
  return {
    name: 'TVP VOD [PL]',
    title: `${quality} • TVP VOD • PL`,
    url: hlsUrl,
    quality,
    headers: {
      'User-Agent': USER_AGENT,
      Referer: 'https://vod.tvp.pl/',
    },
  };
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

    if (normalizedType === 'movie') {
      let matched = null;
      for (let i = 0; i < queries.length; i++) {
        const res = await fetchJson(
          `${API_BASE}/vods/search/VOD?keyword=${encodeURIComponent(queries[i])}&lang=pl&platform=BROWSER`
        );
        matched = pickBestTvpItem(res && res.items, targetTitles, meta.year);
        if (matched) break;
      }
      if (!matched) return [];

      const stream = await resolveTvpPlaylist(matched.id, Boolean(matched.uhd));
      return stream ? [stream] : [];
    }

    // Serial: znajdź serial -> sezon -> dokładny odcinek
    const sNum = parseInt(season, 10);
    const eNum = parseInt(episode, 10);
    if (!sNum || !eNum || sNum < 1 || eNum < 1) return [];

    let matchedSerial = null;
    for (let i = 0; i < queries.length; i++) {
      const res = await fetchJson(
        `${API_BASE}/vods/search/SERIAL?keyword=${encodeURIComponent(queries[i])}&lang=pl&platform=BROWSER`
      );
      matchedSerial = pickBestTvpItem(res && res.items, targetTitles, meta.year);
      if (matchedSerial) break;
    }
    if (!matchedSerial) return [];

    const seasons = await fetchJson(
      `${API_BASE}/vods/serials/${matchedSerial.id}/seasons?lang=pl&platform=BROWSER`
    );
    if (!Array.isArray(seasons) || seasons.length === 0) return [];

    const seasonObj = seasons.find(function (s) {
      return Number(s.number) === sNum;
    });
    if (!seasonObj || !seasonObj.id) return [];

    const episodes = await fetchJson(
      `${API_BASE}/vods/serials/${matchedSerial.id}/seasons/${seasonObj.id}/episodes?lang=pl&platform=BROWSER`
    );
    if (!Array.isArray(episodes) || episodes.length === 0) return [];

    const sortedEps = episodes.slice().sort(function (a, b) {
      return Number(a.number || 0) - Number(b.number || 0);
    });

    // Najpierw dokładne dopasowanie po ep.number; jeśli sezon ma globalną numerację (np. 131..140), dopasuj po indeksie w sezonie
    let epObj = sortedEps.find(function (ep) {
      return Number(ep.number) === eNum;
    });
    if (!epObj && sortedEps.length >= eNum && Number(sortedEps[0].number) > 1) {
      epObj = sortedEps[eNum - 1];
    }

    if (!epObj || !epObj.id || epObj.payable === true) return [];

    const stream = await resolveTvpPlaylist(epObj.id, Boolean(epObj.uhd));
    return stream ? [stream] : [];
  } catch (e) {
    return [];
  }
}

module.exports = { getStreams };
