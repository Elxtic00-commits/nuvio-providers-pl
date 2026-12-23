'use strict';

const { DEFAULT_UA, isChallengeResponse, fetchText } = require('./utils');

const QUALITY_ORDER = [
  { label: '1080p', code: 'hd' },
  { label: '720p', code: 'sd' },
  { label: '480p', code: 'lq' },
  { label: '360p', code: 'vl' },
];

function decodeCdaFileFallback(encoded) {
  let s = String(encoded || '');
  s = s
    .replace('_XDDD', '')
    .replace('_CDA', '')
    .replace('_ADC', '')
    .replace('_CXD', '')
    .replace('_QWE', '')
    .replace('_Q5', '')
    .replace('_IKSDE', '');

  try {
    s = decodeURIComponent(s);
  } catch (e) {
    // ignore malformed URI sequence
  }

  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out += c >= 33 && c <= 126 ? String.fromCharCode(33 + ((c + 14) % 94)) : s.charAt(i);
  }

  const clean = out
    .replace('.cda.mp4', '')
    .replace('.2cda.pl', '.cda.pl')
    .replace('.3cda.pl', '.cda.pl')
    .replace(/^https?:\/\//i, '');

  return clean ? `https://${clean}.mp4` : null;
}

function extractCdaVideoId(embedUrl) {
  const str = String(embedUrl || '');
  const m =
    str.match(/ebd\.cda\.pl\/\d+x\d+\/([a-z0-9]+)/i) ||
    str.match(/cda\.pl\/video\/([a-z0-9]+)/i);
  return m ? m[1] : null;
}

function pickBestQuality(qualitiesObj) {
  if (!qualitiesObj || typeof qualitiesObj !== 'object') {
    return { label: '720p', code: 'sd' };
  }
  for (let i = 0; i < QUALITY_ORDER.length; i++) {
    const q = QUALITY_ORDER[i];
    if (Object.prototype.hasOwnProperty.call(qualitiesObj, q.label)) {
      return { label: q.label, code: qualitiesObj[q.label] || q.code };
    }
  }
  const keys = Object.keys(qualitiesObj).filter(function (k) {
    return k !== 'auto';
  });
  if (keys.length > 0) {
    const last = keys[keys.length - 1];
    return { label: last, code: qualitiesObj[last] };
  }
  return { label: '720p', code: 'sd' };
}

/**
 * Resolver dla CDA.pl (https://www.cda.pl/video/<id> oraz https://ebd.cda.pl/.../<id>).
 * Korzysta z oficjalnego publicznego embeda `ebd.cda.pl` + JSON-RPC `videoGetLink`
 * zwracającego nieszyfrowany strumień DASH (.mpd) lub MP4 (bez DRM).
 */
async function resolveCda(embedUrl, parentReferer) {
  const videoId = extractCdaVideoId(embedUrl);
  if (!videoId) return null;

  const embedPageUrl = `https://ebd.cda.pl/620x368/${videoId}`;
  const res = await fetchText(
    embedPageUrl,
    { Referer: parentReferer || 'https://www.cda.pl/' },
    7000
  );

  if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
    return null;
  }

  const pdMatch =
    res.text.match(/player_data='([^']+)'/i) ||
    res.text.match(/player_data="([^"]+)"/i);
  if (!pdMatch) return null;

  let pd;
  try {
    const jsonText = pdMatch[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    pd = JSON.parse(jsonText);
  } catch (e) {
    return null;
  }

  const video = pd && pd.video;
  if (!video || !video.id) return null;

  const best = pickBestQuality(video.qualities);

  // 1. Preferowana ścieżka: JSON-RPC videoGetLink (obsługuje 1080p/720p/480p DASH/MP4)
  if (video.ts && video.hash2) {
    const opts = {
      method: 'POST',
      headers: {
        'User-Agent': DEFAULT_UA,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Referer: embedPageUrl,
        Origin: 'https://ebd.cda.pl',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'videoGetLink',
        params: [video.id, best.code, video.ts, video.hash2, {}],
        id: 1,
      }),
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
      const rpcRes = await fetch('https://www.cda.pl/', opts);
      if (rpcRes.ok) {
        const rpcJson = await rpcRes.json();
        const respUrl = rpcJson && rpcJson.result && rpcJson.result.resp;
        if (typeof respUrl === 'string' && /^https?:\/\//i.test(respUrl)) {
          return {
            url: respUrl,
            quality: best.label,
            headers: {
              'User-Agent': DEFAULT_UA,
              Referer: 'https://ebd.cda.pl/',
            },
          };
        }
      }
    } catch (e) {
      // Fallback poniżej
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // 2. Fallback: zakodowane pole `video.file` (starsze wideo MP4)
  if (video.file) {
    const mp4Url = decodeCdaFileFallback(video.file);
    if (mp4Url && /^https?:\/\//i.test(mp4Url)) {
      return {
        url: mp4Url,
        quality: best.label,
        headers: {
          'User-Agent': DEFAULT_UA,
          Referer: 'https://ebd.cda.pl/',
        },
      };
    }
  }

  return null;
}

module.exports = {
  resolveCda,
  extractCdaVideoId,
};
