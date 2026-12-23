'use strict';

const {
  DEFAULT_UA,
  extractOrigin,
  isChallengeResponse,
  detectQualityFromText,
  fetchText,
} = require('./utils');
const { unpackAllPacker, extractStreamUrlFromText } = require('./unpacker');

function extractStreamFromHtml(html) {
  const direct = extractStreamUrlFromText(html);
  if (direct) return direct;

  const unpacked = unpackAllPacker(html);
  for (let i = 0; i < unpacked.length; i++) {
    const found = extractStreamUrlFromText(unpacked[i]);
    if (found) return found;
  }
  return null;
}

/**
 * Resolver dla Streamlyplayero / Filemoon (streamlyplayero.online, filemoon.*).
 * 1. Sprawdza bezpośrednie źródło lub P.A.C.K.E.R. w HTML embeda.
 * 2. Jeśli strona osadza wewnętrzny iframe (np. bysekoze.com / Filemoon mirror),
 *    pobiera iframe i szuka strumienia w HTML/P.A.C.K.E.R.
 * 3. Jeśli host wymaga bramki PoW/CAPTCHA (np. Byse /embed/playback -> 403), bezpiecznie zwraca null.
 */
async function resolveStreamlyplayero(embedUrl, parentReferer) {
  const res = await fetchText(
    embedUrl,
    { Referer: parentReferer || 'https://obejrzyj.to/' },
    7000
  );
  if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
    return null;
  }

  const origin = extractOrigin(res.url) || 'https://streamlyplayero.online';
  const directUrl = extractStreamFromHtml(res.text);
  if (directUrl) {
    return {
      url: directUrl,
      quality: detectQualityFromText(embedUrl + ' ' + res.text, '1080p'),
      headers: {
        'User-Agent': DEFAULT_UA,
        Referer: `${origin}/`,
      },
    };
  }

  // Sprawdź zagnieżdżony iframe (np. streamlyplayero.online -> bysekoze.com)
  const iframeMatch = res.text.match(/<iframe[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  if (!iframeMatch) {
    return null;
  }

  const iframeUrl = iframeMatch[1];
  const iframeRes = await fetchText(iframeUrl, { Referer: res.url }, 7000);
  if (!iframeRes || !iframeRes.ok || isChallengeResponse(iframeRes.status, iframeRes.headers, iframeRes.text)) {
    return null;
  }

  const iframeOrigin = extractOrigin(iframeRes.url) || origin;
  const iframeStream = extractStreamFromHtml(iframeRes.text);
  if (iframeStream) {
    return {
      url: iframeStream,
      quality: detectQualityFromText(iframeUrl + ' ' + iframeRes.text, '1080p'),
      headers: {
        'User-Agent': DEFAULT_UA,
        Referer: `${iframeOrigin}/`,
      },
    };
  }

  // Wariant Byse SPA (ahetxy.org): brak bezpośredniego streamu bez bramki PoW/CAPTCHA -> zwracamy null.
  return null;
}

module.exports = {
  resolveStreamlyplayero,
};
