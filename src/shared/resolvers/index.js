'use strict';

const { extractDomain, withTimeout, runWithConcurrency } = require('./utils');
const { resolveVidneo } = require('./vidneo');
const { resolveStreamlyplayero } = require('./streamlyplayero');
const { resolveDoodstream } = require('./doodstream');
const { resolveLuluvdo } = require('./luluvdo');
const { resolveSavefiles } = require('./savefiles');
const { resolveVeev } = require('./veev');

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_CONCURRENCY = 4;

function pickResolver(embedUrl) {
  const domain = extractDomain(embedUrl);
  if (!domain) return null;

  if (/vidneo\./i.test(domain)) {
    return resolveVidneo;
  }
  if (/streamlyplayero\.|filemoon\.|bysekoze\./i.test(domain)) {
    return resolveStreamlyplayero;
  }
  if (/dood|d000d|d0o0d|do0od|ds2play|myvidplay/i.test(domain)) {
    return resolveDoodstream;
  }
  if (/luluvdo\.|lulustream\.|luluvid\./i.test(domain)) {
    return resolveLuluvdo;
  }
  if (/savefiles\./i.test(domain)) {
    return resolveSavefiles;
  }
  if (/veev\./i.test(domain)) {
    return resolveVeev;
  }

  return null;
}

/**
 * Rozwiązuje pojedynczy embed do bezpośredniego strumienia `{ url, quality, headers } | null`
 * z twardym limitem czasu (domyślnie 8s przez Promise.race).
 */
function resolveEmbed(embedUrl, parentReferer, options) {
  const opts = options || {};
  const timeoutMs = opts.timeoutMs || DEFAULT_TIMEOUT_MS;
  const resolver = pickResolver(embedUrl);
  if (!resolver) {
    return Promise.resolve(null);
  }
  return withTimeout(resolver(embedUrl, parentReferer), timeoutMs);
}

/**
 * Rozwiązuje listę obiektów embedów równolegle z limitem współbieżności (domyślnie 4, max 5).
 */
async function resolveEmbedsConcurrent(embeds, parentReferer, options) {
  if (!Array.isArray(embeds) || embeds.length === 0) return [];
  const opts = options || {};
  const concurrency = Math.max(1, Math.min(opts.concurrency || DEFAULT_CONCURRENCY, 5));
  const timeoutMs = opts.timeoutMs || DEFAULT_TIMEOUT_MS;

  const resolved = await runWithConcurrency(embeds, concurrency, async function (embed) {
    const result = await resolveEmbed(embed.embedUrl, parentReferer, { timeoutMs });
    if (!result || !result.url) return null;
    return {
      embed,
      stream: result,
    };
  });

  return resolved.filter(Boolean);
}

module.exports = {
  resolveEmbed,
  resolveEmbedsConcurrent,
  pickResolver,
};
