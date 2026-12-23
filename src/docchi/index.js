'use strict';

const { fetchEmbeds } = require('./search');
const { resolveEmbedsConcurrent } = require('../shared/resolvers');

const PROVIDER_REFERER = 'https://docchi.pl/';
const RESOLVER_TIMEOUT_MS = 8000;
const RESOLVER_CONCURRENCY = 4;

function qualityScore(quality) {
  const q = String(quality || '').toLowerCase();
  if (q.indexOf('2160') !== -1 || q.indexOf('4k') !== -1) return 2160;
  if (q.indexOf('1080') !== -1) return 1080;
  if (q.indexOf('720') !== -1) return 720;
  if (q.indexOf('480') !== -1) return 480;
  if (q.indexOf('360') !== -1) return 360;
  return 0;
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
    const hoster = embed.hoster || 'Stream';
    const lang = embed.language || 'Napisy PL';

    sortable.push({
      _qScore: qualityScore(quality),
      item: {
        name: `Docchi [${lang}]`,
        title: `${quality} • ${hoster} • ${lang}`,
        url,
        quality,
        headers: entry.stream.headers || {},
      },
    });
  }

  sortable.sort(function (a, b) {
    return b._qScore - a._qScore;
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

    const resolved = await resolveEmbedsConcurrent(embeds, PROVIDER_REFERER, {
      concurrency: RESOLVER_CONCURRENCY,
      timeoutMs: RESOLVER_TIMEOUT_MS,
    });

    return sortAndFormatStreams(resolved);
  } catch (e) {
    return [];
  }
}

module.exports = { getStreams };
