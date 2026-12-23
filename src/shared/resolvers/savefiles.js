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
 * Resolver dla SaveFiles (savefiles.com).
 * Jeśli hoster zwraca Cloudflare challenge (403 / Just a moment), bezpiecznie zwraca null.
 * W przeciwnym razie rozpakowuje P.A.C.K.E.R. bez eval() i wyciąga URL .m3u8/.mp4.
 */
async function resolveSavefiles(embedUrl, parentReferer) {
  const res = await fetchText(
    embedUrl,
    { Referer: parentReferer || '' },
    7000
  );
  if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
    return null;
  }

  const html = res.text;
  const origin = extractOrigin(res.url) || 'https://savefiles.com';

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
    quality: detectQualityFromText(html, '1080p'),
    headers: {
      'User-Agent': DEFAULT_UA,
      Referer: `${origin}/`,
    },
  };
}

module.exports = {
  resolveSavefiles,
};
