'use strict';

const {
  DEFAULT_UA,
  extractOrigin,
  isChallengeResponse,
  detectQualityFromText,
  fetchText,
} = require('./utils');
const {
  base64Decode,
  xorDecode,
  unpackAllPacker,
  extractStreamUrlFromText,
} = require('./unpacker');

/**
 * Dekoduje konfigurację strumienia zakodowaną Base64 / XOR, jeśli występuje w HTML playera Veev.
 */
function tryDecodeVeevConfig(html) {
  // 1. Bezpośredni lub P.A.C.K.E.R. stream
  const direct = extractStreamUrlFromText(html);
  if (direct) return direct;

  const unpacked = unpackAllPacker(html);
  for (let i = 0; i < unpacked.length; i++) {
    const found = extractStreamUrlFromText(unpacked[i]);
    if (found) return found;
  }

  // 2. Zakodowana konfiguracja base64 / XOR (np. atob("...") lub config/ch/fc)
  const b64Matches = html.match(/(?:atob|decode)\(\s*["']([A-Za-z0-9+/=_-]{24,})["']\s*\)/g) || [];
  for (let i = 0; i < b64Matches.length; i++) {
    const inner = b64Matches[i].match(/["']([A-Za-z0-9+/=_-]{24,})["']/);
    if (!inner) continue;
    const decoded = base64Decode(inner[1]);
    const url = extractStreamUrlFromText(decoded);
    if (url) return url;
  }

  // 3. Wariant z kluczem XOR w konfiguracji playera (np. {"data":"...","key":"..."})
  const xorMatch = html.match(/"data"\s*:\s*"([A-Za-z0-9+/=_-]{24,})"\s*,\s*"key"\s*:\s*"([^"]+)"/);
  if (xorMatch) {
    const raw = base64Decode(xorMatch[1]);
    const xored = xorDecode(raw, xorMatch[2]);
    const url = extractStreamUrlFromText(xored);
    if (url) return url;
  }

  return null;
}

/**
 * Resolver dla Veev (veev.to).
 * Przy wykryciu Cloudflare Turnstile / CAPTCHA bezpiecznie zwraca null.
 */
async function resolveVeev(embedUrl, parentReferer) {
  const res = await fetchText(
    embedUrl,
    { Referer: parentReferer || '' },
    7000
  );
  if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
    return null;
  }

  const origin = extractOrigin(res.url) || 'https://veev.to';
  const streamUrl = tryDecodeVeevConfig(res.text);
  if (!streamUrl) return null;

  return {
    url: streamUrl,
    quality: detectQualityFromText(res.text, '720p'),
    headers: {
      'User-Agent': DEFAULT_UA,
      Referer: `${origin}/`,
    },
  };
}

module.exports = {
  resolveVeev,
  tryDecodeVeevConfig,
};
