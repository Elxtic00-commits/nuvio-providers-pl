'use strict';

const { fetchEmbeds } = require('./search');
const { resolveEmbedsConcurrent } = require('../shared/resolvers');

const PROVIDER_REFERER = 'https://virpe.cc/';
const RESOLVER_TIMEOUT_MS = 8000;
const RESOLVER_CONCURRENCY = 4;

function qualityScore(quality) {
  const q = String(quality || '').toLowerCase();
  if (q.indexOf('2160') !== -1 || q.indexOf('4k') !== -1) return 2160;
  if (q.indexOf('1440') !== -1) return 1440;
  if (q.indexOf('1080') !== -1) return 1080;
  if (q.indexOf('720') !== -1) return 720;
  if (q.indexOf('480') !== -1) return 480;
  if (q.indexOf('360') !== -1) return 360;
  if (q === 'hd') return 700;
  return 0;
}

function languageScore(lang) {
  const l = String(lang || '').toLowerCase();
  if (l.indexOf('lektor') !== -1) return 4;
  if (l.indexOf('napisy') !== -1) return 3;
  if (l.indexOf('dubbing') !== -1) return 2;
  if (l === 'pl' || l.indexOf('pl') !== -1) return 1;
  return 0;
}

function formatNameTag(lang) {
  if (lang === 'Lektor') return 'PL Lektor';
  if (lang === 'Dubbing') return 'PL Dubbing';
  if (lang === 'Napisy PL') return 'Napisy PL';
  if (lang === 'ENG') return 'ENG';
  return 'PL';
}

function sortAndFormatStreams(resolvedEntries) {
  const seenUrls = {};
  const sortable = [];

  for (let i = 0; i < resolvedEntries.length; i++) {
    const entry = resolvedEntries[i];
    if (!entry || !entry.stream || !entry.stream.url) continue;

    const url = entry.stream.url;
    if (seenUrls[url]) continue;
    seenUrls[url] = true;

    const embed = entry.embed || {};
    const quality = entry.stream.quality || embed.quality || '720p';
    const lang = embed.language || 'PL';
    const hoster = embed.hoster || 'Stream';
    const nameTag = formatNameTag(lang);

    sortable.push({
      _qScore: qualityScore(quality),
      _lScore: languageScore(lang),
      item: {
        name: `Virpe [${nameTag}]`,
        title: `${quality} • ${hoster} • ${lang}`,
        url,
        quality,
        headers: entry.stream.headers || {},
      },
    });
  }

  sortable.sort(function (a, b) {
    if (b._qScore !== a._qScore) return b._qScore - a._qScore;
    return b._lScore - a._lScore;
  });

  return sortable.map(function (entry) {
    return entry.item;
  });
}

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const embeds = await fetchEmbeds(tmdbId, mediaType, season, episode);
    if (!Array.isArray(embeds) || embeds.length === 0) {
      return [];
    }

    const referer = (embeds[0] && embeds[0].pageReferer) || PROVIDER_REFERER;
    const resolved = await resolveEmbedsConcurrent(embeds, referer, {
      concurrency: RESOLVER_CONCURRENCY,
      timeoutMs: RESOLVER_TIMEOUT_MS,
    });

    return sortAndFormatStreams(resolved);
  } catch (e) {
    return [];
  }
}

module.exports = { getStreams };
