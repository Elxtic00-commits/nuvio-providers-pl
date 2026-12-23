'use strict';

const {
  DEFAULT_UA,
  extractOrigin,
  isChallengeResponse,
  detectQualityFromText,
  fetchText,
  randomAlnum,
} = require('./utils');

/**
 * Resolver dla Doodstream i dynamicznych domen lustrzanych
 * (dood.*, d000d.*, d0o0d.*, ds2play.*, doods.*, do0od.*, myvidplay.*, itp.).
 *
 * Przepływ:
 * 1. Pobiera stronę embeda (śledząc przekierowania na aktualną domenę lustrzaną).
 * 2. Wyciąga ścieżkę `/pass_md5/...` oraz parametr `token=...`.
 * 3. Wykonuje GET `${mirrorOrigin}/pass_md5/...` z obowiązkowym nagłówkiem `Referer`.
 * 4. Dokleja 10 losowych znaków alfanumerycznych + `?token=<token>&expiry=<timestamp>`.
 */
async function resolveDoodstream(embedUrl, parentReferer) {
  const res = await fetchText(
    embedUrl,
    { Referer: parentReferer || '' },
    7000
  );
  if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
    return null;
  }

  const html = res.text;
  const finalUrl = res.url || embedUrl;
  const mirrorOrigin = extractOrigin(finalUrl);
  if (!mirrorOrigin) return null;

  const passMatch = html.match(/(\/pass_md5\/[^'"\s<>]+)/);
  if (!passMatch) {
    return null;
  }

  const passPath = passMatch[1];
  const tokenMatch =
    html.match(/[?&]token=([a-zA-Z0-9_-]+)/) ||
    html.match(/makePlay[\s\S]{0,200}?token=([a-zA-Z0-9_-]+)/);
  const token = tokenMatch ? tokenMatch[1] : passPath.split('/').pop();

  const passRes = await fetchText(
    `${mirrorOrigin}${passPath}`,
    {
      Referer: finalUrl,
      'X-Requested-With': 'XMLHttpRequest',
    },
    7000
  );

  if (!passRes || !passRes.ok) {
    return null;
  }

  const baseStreamUrl = String(passRes.text || '').trim();
  if (!/^https?:\/\//i.test(baseStreamUrl)) {
    return null;
  }

  const finalStreamUrl = `${baseStreamUrl}${randomAlnum(10)}?token=${encodeURIComponent(token)}&expiry=${Date.now()}`;
  const quality = detectQualityFromText(html, '720p');

  return {
    url: finalStreamUrl,
    quality,
    headers: {
      'User-Agent': DEFAULT_UA,
      Referer: `${mirrorOrigin}/`,
    },
  };
}

module.exports = {
  resolveDoodstream,
};
