'use strict';

const {
  DEFAULT_UA,
  extractOrigin,
  isChallengeResponse,
  detectQualityFromText,
  fetchText,
} = require('./utils');

/**
 * Resolver dla Vidara (vidara.to oraz dynamicznych luster `MIRROR`, np. ogbnequ.store).
 * Przepływ:
 * 1. Pobiera stronę embeda i wykrywa aktualne lustro (`var MIRROR = 'https://.../e/<code>'`).
 * 2. Wywołuje POST `${mirrorOrigin}/api/stream` z JSON `{ filecode }`.
 * 3. Zwraca `streaming_url` (.m3u8) z wymaganym nagłówkiem Referer.
 */
async function resolveVidara(embedUrl, parentReferer) {
  const firstRes = await fetchText(
    embedUrl,
    { Referer: parentReferer || '' },
    7000
  );
  if (!firstRes || !firstRes.ok || isChallengeResponse(firstRes.status, firstRes.headers, firstRes.text)) {
    return null;
  }

  const mirrorMatch = firstRes.text.match(/var\s+MIRROR\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
  const targetUrl = mirrorMatch ? mirrorMatch[1] : (firstRes.url || embedUrl);
  const targetOrigin = extractOrigin(targetUrl);
  const codeMatch = targetUrl.match(/\/(?:e|v)\/([a-zA-Z0-9_-]+)/);

  if (!targetOrigin || !codeMatch) {
    return null;
  }

  const filecode = codeMatch[1];
  const opts = {
    method: 'POST',
    headers: {
      'User-Agent': DEFAULT_UA,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Referer: targetUrl,
      Origin: targetOrigin,
    },
    body: JSON.stringify({ filecode }),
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
    const res = await fetch(`${targetOrigin}/api/stream`, opts);
    if (!res.ok) return null;
    const data = await res.json();
    const streamUrl = data && (data.streaming_url || data.url || data.hls || data.file);
    if (!streamUrl || !/^https?:\/\//i.test(streamUrl)) {
      return null;
    }

    return {
      url: streamUrl,
      quality: detectQualityFromText(firstRes.text, '720p'),
      headers: {
        'User-Agent': DEFAULT_UA,
        Referer: `${targetOrigin}/`,
      },
    };
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

module.exports = {
  resolveVidara,
};
