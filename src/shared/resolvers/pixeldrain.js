'use strict';

const { DEFAULT_UA, detectQualityFromText, fetchText } = require('./utils');

/**
 * Resolver dla Pixeldrain (pixeldrain.com / pixeldrain.net).
 * Obsługuje linki /u/<id>, /e/<id>, /api/file/<id> i zwraca bezpośredni URL strumienia MP4/MKV.
 */
async function resolvePixeldrain(embedUrl) {
  const match = String(embedUrl || '').match(/pixeldrain\.(?:com|net)\/(?:u|e|api\/file)\/([a-zA-Z0-9_-]+)/i);
  if (!match) return null;

  const fileId = match[1];
  const infoUrl = `https://pixeldrain.com/api/file/${fileId}/info`;
  const streamUrl = `https://pixeldrain.com/api/file/${fileId}`;

  let quality = '1080p';
  const infoRes = await fetchText(infoUrl, { Accept: 'application/json' }, 6000);
  if (infoRes && infoRes.ok) {
    try {
      const info = JSON.parse(infoRes.text);
      if (info && info.success === false) return null;
      if (info && info.name) {
        quality = detectQualityFromText(info.name, '1080p');
      }
    } catch (e) {
      // ignore metadata parse error
    }
  } else if (infoRes && infoRes.status === 404) {
    return null;
  }

  return {
    url: streamUrl,
    quality,
    headers: {
      'User-Agent': DEFAULT_UA,
      Referer: 'https://pixeldrain.com/',
    },
  };
}

module.exports = {
  resolvePixeldrain,
};
