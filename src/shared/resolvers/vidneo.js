'use strict';

const {
  DEFAULT_UA,
  extractOrigin,
  isChallengeResponse,
  detectQualityFromText,
  fetchText,
} = require('./utils');

/**
 * Resolver dla Vidneo (vidneo.cc).
 * Wyciąga bezpośredni URL master.m3u8 z payloadu Next.js w HTML embeda.
 */
async function resolveVidneo(embedUrl, parentReferer) {
  const res = await fetchText(
    embedUrl,
    { Referer: parentReferer || 'https://obejrzyj.to/' },
    7000
  );
  if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
    return null;
  }

  const html = res.text;
  const origin = extractOrigin(res.url) || 'https://vidneo.cc';

  // Szukamy bezpośredniego URL .m3u8 (Next.js ucieka czasem cudzysłowy \"https://...m3u8\")
  const m3u8Match = html.match(/https?:\/\/[^"'\\\s<>]+\.m3u8(?:\?[^"'\\\s<>]*)?/i);
  if (!m3u8Match) {
    return null;
  }

  const streamUrl = m3u8Match[0].replace(/\\\//g, '/');
  const titleMatch = html.match(/\\"title\\":\\"([^\\"]+)\\"/) || html.match(/"title":"([^"]+)"/);
  const quality = detectQualityFromText(titleMatch ? titleMatch[1] : html, '1080p');

  return {
    url: streamUrl,
    quality,
    headers: {
      'User-Agent': DEFAULT_UA,
      Referer: `${origin}/`,
    },
  };
}

module.exports = {
  resolveVidneo,
};
