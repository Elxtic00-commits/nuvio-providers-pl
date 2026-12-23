'use strict';

const { getTmdbMeta } = require('../shared/tmdb');

const BASE_URL = 'https://virpe.cc';
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const POLISH_CHAR_MAP = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z',
  Ą: 'a', Ć: 'c', Ę: 'e', Ł: 'l', Ń: 'n', Ó: 'o', Ś: 's', Ź: 'z', Ż: 'z',
};

const KNOWN_HOSTER_PATTERNS = [
  { re: /vidmoly\./i, name: 'Vidmoly' },
  { re: /voe\./i, name: 'Voe' },
  { re: /vidara\./i, name: 'Vidara' },
  { re: /vidneo\./i, name: 'Vidneo' },
  { re: /pixeldrain\./i, name: 'Pixeldrain' },
  { re: /streamlyplayero\.|filemoon\./i, name: 'Streamlyplayero' },
  { re: /dood|d000d|d0o0d|do0od|ds2play|myvidplay/i, name: 'Doodstream' },
  { re: /luluvdo\.|lulustream\.|luluvid\./i, name: 'Luluvdo' },
  { re: /savefiles\./i, name: 'Savefiles' },
  { re: /veev\./i, name: 'Veev' },
];

function stripDiacritics(str) {
  return String(str || '').replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
    return POLISH_CHAR_MAP[ch] || ch;
  });
}

function normalizeText(str) {
  return stripDiacritics(str)
    .toLowerCase()
    .replace(/['"`’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function slugify(str) {
  return stripDiacritics(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractDomain(urlStr) {
  const m = String(urlStr || '').match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i);
  return m ? m[1].toLowerCase() : '';
}

function pad2(num) {
  return num < 10 ? '0' + String(num) : String(num);
}

async function fetchHtml(url, options) {
  const opts = Object.assign(
    {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
    },
    options || {}
  );

  let timer = null;
  if (typeof AbortController !== 'undefined') {
    const ctrl = new AbortController();
    opts.signal = ctrl.signal;
    timer = setTimeout(function () {
      ctrl.abort();
    }, 9000);
  }

  try {
    const res = await fetch(url, opts);
    if (!res.ok) return null;
    return await res.text();
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function searchVirpe(query) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];

  const body =
    'searchword=' + encodeURIComponent(trimmed) +
    '&searchbutton=Go&option=search&Itemid=16';

  const html = await fetchHtml(`${BASE_URL}/search.html`, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'pl-PL,pl;q=0.9',
      'Content-Type': 'application/x-www-form-urlencoded',
      Referer: `${BASE_URL}/`,
    },
    body,
  });

  if (!html) return [];

  const formIdx = html.indexOf('name="searchform"');
  const startIdx = formIdx >= 0 ? html.indexOf('</form>', formIdx) : 0;
  const slice = startIdx >= 0 ? html.slice(startIdx) : html;

  const links = [];
  const seen = {};
  const re = /<a[^>]+href=["'](https?:\/\/virpe\.cc\/[^"']+)["'][^>]*>([\s\S]{0,180}?)<\/a>/gi;
  let m;
  while ((m = re.exec(slice)) !== null) {
    const url = m[1];
    if (seen[url]) continue;
    const text = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    seen[url] = true;
    links.push({ url, text });
  }

  return links;
}

function matchesEpisode(link, targetTitles, sNum, eNum) {
  if (!/\.html$/i.test(link.url)) return false;

  const normText = normalizeText(link.text);
  const urlSlug = link.url.split('/').pop().replace(/\.html$/i, '').toLowerCase();
  const sPad = pad2(sNum);
  const ePad = pad2(eNum);

  for (let i = 0; i < targetTitles.length; i++) {
    const t = targetTitles[i];
    const tSlug = slugify(t);
    if (!t || !tSlug) continue;

    if (sNum === 1) {
      if (
        normText === `${t} odcinek ${eNum}` ||
        normText === `${t} odcinek ${ePad}` ||
        normText === `${t} 1 odcinek ${eNum}` ||
        normText === `${t} sezon 1 odcinek ${eNum}` ||
        normText === `${t} s01e${ePad}` ||
        urlSlug === `${tSlug}-odcinek-${eNum}` ||
        urlSlug === `${tSlug}-odcinek-${ePad}` ||
        urlSlug === `${tSlug}-1-odcinek-${eNum}` ||
        urlSlug === `${tSlug}-s01e${ePad}`
      ) {
        return true;
      }
    } else {
      if (
        normText === `${t} ${sNum} odcinek ${eNum}` ||
        normText === `${t} ${sNum} odcinek ${ePad}` ||
        normText === `${t} sezon ${sNum} odcinek ${eNum}` ||
        normText === `${t} s${sPad}e${ePad}` ||
        urlSlug === `${tSlug}-${sNum}-odcinek-${eNum}` ||
        urlSlug === `${tSlug}-${sNum}-odcinek-${ePad}` ||
        urlSlug === `${tSlug}-sezon-${sNum}-odcinek-${eNum}` ||
        urlSlug === `${tSlug}-s${sPad}e${ePad}`
      ) {
        return true;
      }
    }
  }

  return false;
}

function matchesMovie(link, targetTitles, targetYear) {
  if (!/\.html$/i.test(link.url)) return false;
  if (/odcinek-\d+|sezon-\d+|s\d{2}e\d{2}/i.test(link.url)) return false;

  const normText = normalizeText(link.text);
  const urlSlug = link.url.split('/').pop().replace(/\.html$/i, '').toLowerCase();

  // Jeśli link ma rok w tekście i znamy rok docelowy, zweryfikuj ±1 rok
  const yearInText = normText.match(/\b(19\d{2}|20\d{2})\b/);
  if (yearInText && targetYear) {
    if (Math.abs(parseInt(yearInText[1], 10) - Number(targetYear)) > 1) {
      return false;
    }
  }

  for (let i = 0; i < targetTitles.length; i++) {
    const t = targetTitles[i];
    const tSlug = slugify(t);
    if (!t || !tSlug) continue;

    if (
      normText === t ||
      normText.indexOf(`${t} `) === 0 && /^(lektor|napisy|dubbing|pl|hd|1080p|720p|\d{4})\b/.test(normText.slice(t.length + 1)) ||
      urlSlug === tSlug
    ) {
      return true;
    }
  }

  return false;
}

function detectLanguageFromPage(html) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const headerText = `${titleMatch ? titleMatch[1] : ''} ${h1Match ? h1Match[1] : ''}`;

  if (/\blektor\b/i.test(headerText)) return 'Lektor';
  if (/\bdubbing\b/i.test(headerText)) return 'Dubbing';
  if (/\bnapisy\b/i.test(headerText)) return 'Napisy PL';
  return 'PL';
}

function detectQualityFromPage(html, embedUrl) {
  const combined = `${embedUrl} ${(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ''])[1]}`;
  const m = combined.match(/(2160p|4k|1080p|720p|480p)/i);
  if (m) {
    const q = m[1].toLowerCase();
    return q === '4k' ? '2160p' : q;
  }
  return '720p';
}

function extractEmbedsFromPage(html, pageUrl) {
  const embeds = [];
  const seen = {};
  const language = detectLanguageFromPage(html);

  const urlRegex = /https?:\/\/[^"'\s<>)]+/gi;
  let m;
  while ((m = urlRegex.exec(html)) !== null) {
    const rawUrl = m[0].replace(/&amp;/g, '&');
    if (seen[rawUrl]) continue;

    const domain = extractDomain(rawUrl);
    if (!domain || /virpe\.cc/i.test(domain)) continue;

    let matchedHoster = null;
    for (let i = 0; i < KNOWN_HOSTER_PATTERNS.length; i++) {
      if (KNOWN_HOSTER_PATTERNS[i].re.test(domain)) {
        matchedHoster = KNOWN_HOSTER_PATTERNS[i].name;
        break;
      }
    }
    if (!matchedHoster) continue;

    // Wymagaj ścieżki embeda/pliku, nie gołej strony głównej hostera
    if (!/^https?:\/\/[^/]+\/.{3,}/i.test(rawUrl)) continue;

    seen[rawUrl] = true;
    embeds.push({
      embedUrl: rawUrl,
      hoster: matchedHoster,
      hosterDomain: domain,
      quality: detectQualityFromPage(html, rawUrl),
      language,
      pageReferer: pageUrl,
      source: 'virpe.cc',
    });
  }

  return embeds;
}

async function fetchEmbeds(tmdbId, mediaType, season, episode, options) {
  const normalizedType = mediaType === 'movie' ? 'movie' : 'tv';
  const meta = await getTmdbMeta(tmdbId, normalizedType, options);

  const queries = [];
  const targetTitles = [];
  const candidatesRaw = [meta.plTitle, meta.originalTitle, meta.altTitle];
  for (let i = 0; i < candidatesRaw.length; i++) {
    const q = candidatesRaw[i];
    if (!q) continue;
    const norm = normalizeText(q);
    if (norm && targetTitles.indexOf(norm) === -1) {
      targetTitles.push(norm);
      queries.push(q);
    }
  }

  if (queries.length === 0) return [];

  const sNum = normalizedType === 'tv' ? parseInt(season, 10) : null;
  const eNum = normalizedType === 'tv' ? parseInt(episode, 10) : null;
  if (normalizedType === 'tv' && (!sNum || !eNum || sNum < 1 || eNum < 1)) {
    return [];
  }

  let matchedPageUrl = null;

  for (let qIdx = 0; qIdx < queries.length; qIdx++) {
    const links = await searchVirpe(queries[qIdx]);
    if (links.length === 0) continue;

    if (normalizedType === 'tv') {
      // 1. Bezpośrednie trafienie odcinka w wynikach wyszukiwania
      const directEp = links.find(function (l) {
        return matchesEpisode(l, targetTitles, sNum, eNum);
      });
      if (directEp) {
        matchedPageUrl = directEp.url;
        break;
      }

      // 2. Fallback: katalog serialu (URL kończący się na `/`)
      const seriesFolder = links.find(function (l) {
        if (!/\/$/.test(l.url)) return false;
        const nt = normalizeText(l.text);
        return targetTitles.indexOf(nt) !== -1;
      });
      if (seriesFolder) {
        const folderHtml = await fetchHtml(seriesFolder.url);
        if (folderHtml) {
          const folderLinks = [];
          const re = /<a[^>]+href=["'](https?:\/\/virpe\.cc\/[^"']+\.html)["'][^>]*>([\s\S]{0,180}?)<\/a>/gi;
          let m;
          while ((m = re.exec(folderHtml)) !== null) {
            folderLinks.push({
              url: m[1],
              text: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            });
          }
          const epInFolder = folderLinks.find(function (l) {
            return matchesEpisode(l, targetTitles, sNum, eNum);
          });
          if (epInFolder) {
            matchedPageUrl = epInFolder.url;
            break;
          }
        }
      }
    } else {
      const movieHit = links.find(function (l) {
        return matchesMovie(l, targetTitles, meta.year);
      });
      if (movieHit) {
        matchedPageUrl = movieHit.url;
        break;
      }
    }
  }

  if (!matchedPageUrl) return [];

  const pageHtml = await fetchHtml(matchedPageUrl);
  if (!pageHtml) return [];

  return extractEmbedsFromPage(pageHtml, matchedPageUrl);
}

module.exports = {
  fetchEmbeds,
  extractEmbedsFromPage,
  matchesEpisode,
  matchesMovie,
};
