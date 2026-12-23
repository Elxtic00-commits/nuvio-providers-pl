'use strict';

const {
  DEFAULT_UA,
  extractOrigin,
  isChallengeResponse,
  detectQualityFromText,
  fetchText,
} = require('./utils');
const { base64Decode, extractStreamUrlFromText } = require('./unpacker');

const VOE_TOKENS = ['@$', '^^', '~@', '%?', '*~', '!!', '#&'];

function rot13(str) {
  return String(str || '').replace(/[a-zA-Z]/g, function (c) {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

/**
 * Dekoduje nowoczesny payload VOE z tagu <script type="application/json">["..."]</script>
 * w 100% czystym JS (Hermes-safe, bez Buffer i bez eval).
 */
function decodeVoeJsonPayload(encoded) {
  try {
    let s = rot13(encoded);
    for (let i = 0; i < VOE_TOKENS.length; i++) {
      s = s.split(VOE_TOKENS[i]).join('');
    }
    const firstB64 = base64Decode(s);
    let shifted = '';
    for (let i = 0; i < firstB64.length; i++) {
      shifted += String.fromCharCode(firstB64.charCodeAt(i) - 3);
    }
    const reversed = shifted.split('').reverse().join('');
    const jsonStr = base64Decode(reversed);
    return JSON.parse(jsonStr);
  } catch (e) {
    return null;
  }
}

/**
 * Resolver dla VOE (voe.sx oraz dynamiczne lustra, np. brittanytotalunder.com).
 */
async function resolveVoe(embedUrl, parentReferer) {
  const firstRes = await fetchText(
    embedUrl,
    { Referer: parentReferer || '' },
    7000
  );
  if (!firstRes || !firstRes.ok || isChallengeResponse(firstRes.status, firstRes.headers, firstRes.text)) {
    return null;
  }

  let html = firstRes.text;
  let finalUrl = firstRes.url || embedUrl;

  // VOE często zwraca krótki stub przekierowujący przez window.location.href na aktualne lustro
  const jsRedirect = html.match(/window\.location\.href\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
  if (jsRedirect && jsRedirect[1] !== finalUrl) {
    const mirrorRes = await fetchText(jsRedirect[1], { Referer: finalUrl }, 7000);
    if (!mirrorRes || !mirrorRes.ok || isChallengeResponse(mirrorRes.status, mirrorRes.headers, mirrorRes.text)) {
      return null;
    }
    html = mirrorRes.text;
    finalUrl = mirrorRes.url || jsRedirect[1];
  }

  const origin = extractOrigin(finalUrl) || 'https://voe.sx';

  // 1. Nowoczesny format <script type="application/json">["..."]</script>
  const jsonTag = html.match(/<script\s+type=["']application\/json["'][^>]*>\s*\[\s*"([^"]+)"\s*\]\s*<\/script>/i);
  if (jsonTag) {
    const decoded = decodeVoeJsonPayload(jsonTag[1]);
    const streamUrl = decoded && (decoded.source || decoded.direct_access_url);
    if (streamUrl && /^https?:\/\//i.test(streamUrl)) {
      return {
        url: streamUrl,
        quality: detectQualityFromText((decoded && decoded.title) || html, '720p'),
        headers: {
          'User-Agent': DEFAULT_UA,
          Referer: `${origin}/`,
        },
      };
    }
  }

  // 2. Klasyczny format base64 'hls': '...'
  const hlsB64 = html.match(/['"]hls['"]\s*:\s*['"]([A-Za-z0-9+/=_-]{20,})['"]/i);
  if (hlsB64) {
    const decodedUrl = base64Decode(hlsB64[1]);
    if (/^https?:\/\//i.test(decodedUrl)) {
      return {
        url: decodedUrl,
        quality: detectQualityFromText(html, '720p'),
        headers: {
          'User-Agent': DEFAULT_UA,
          Referer: `${origin}/`,
        },
      };
    }
  }

  // 3. Bezpośredni URL w HTML
  const direct = extractStreamUrlFromText(html);
  if (direct) {
    return {
      url: direct,
      quality: detectQualityFromText(html, '720p'),
      headers: {
        'User-Agent': DEFAULT_UA,
        Referer: `${origin}/`,
      },
    };
  }

  return null;
}

module.exports = {
  resolveVoe,
  decodeVoeJsonPayload,
};
