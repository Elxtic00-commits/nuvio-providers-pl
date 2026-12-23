'use strict';

const {
  DEFAULT_UA,
  extractOrigin,
  isChallengeResponse,
  detectQualityFromText,
  fetchText,
} = require('./utils');
const { unpackAllPacker, extractStreamUrlFromText } = require('./unpacker');

/**
 * Resolver dla Luluvdo / LuluStream (luluvdo.*, lulustream.*, luluvid.*).
 * Obsługuje bezpośrednie konfiguracje JWPlayer (`file:"..."`) oraz kod spakowany P.A.C.K.E.R. (bez eval()).
 */
async function resolveLuluvdo(embedUrl, parentReferer) {
  const res = await fetchText(
    embedUrl,
    { Referer: parentReferer || '' },
    7000
  );
  if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
    return null;
  }

  const html = res.text;
  const origin = extractOrigin(res.url) || 'https://luluvdo.com';

  let streamUrl = extractStreamUrlFromText(html);
  if (!streamUrl) {
    const unpacked = unpackAllPacker(html);
    for (let i = 0; i < unpacked.length; i++) {
      streamUrl = extractStreamUrlFromText(unpacked[i]);
      if (streamUrl) break;
    }
  }

  if (!streamUrl) return null;

  return {
    url: streamUrl,
    quality: detectQualityFromText(html, '720p'),
    headers: {
      'User-Agent': DEFAULT_UA,
      Referer: `${origin}/`,
    },
  };
}

module.exports = {
  resolveLuluvdo,
};
