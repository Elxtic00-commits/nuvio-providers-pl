"use strict";

function asyncGeneratorStep(n, t, e, r, o, a, c) { try { var i = n[a](c), u = i.value; } catch (n) { return void e(n); } i.done ? t(u) : Promise.resolve(u).then(r, o); }
function _asyncToGenerator(n) { return function () { var t = this, e = arguments; return new Promise(function (r, o) { var a = n.apply(t, e); function _next(n) { asyncGeneratorStep(a, r, o, _next, _throw, "next", n); } function _throw(n) { asyncGeneratorStep(a, r, o, _next, _throw, "throw", n); } _next(void 0); }); }; }
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = {
    exports: {}
  }).exports, mod), mod.exports;
};
var require_tmdb = __commonJS({
  "src/shared/tmdb.js"(exports2, module2) {
    "use strict";

    var DEFAULT_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
    var ELFHOSTED_BASE = "https://tmdb.elfhosted.com";
    var ELFHOSTED_PL_CONFIG = encodeURIComponent(JSON.stringify({
      language: "pl-PL"
    }));
    var TMDB_API_BASE = "https://api.themoviedb.org/3";
    var WIKIDATA_SPARQL = "https://query.wikidata.org/sparql";
    function extractYear(value) {
      if (typeof value === "number" && value >= 1880 && value <= 2100) {
        return value;
      }
      if (typeof value !== "string") return null;
      const match = value.match(/(\d{4})/);
      if (!match) return null;
      const year = parseInt(match[1], 10);
      return year >= 1880 && year <= 2100 ? year : null;
    }
    function getConfiguredApiKey(explicitKey) {
      if (explicitKey && typeof explicitKey === "string") return explicitKey.trim();
      if (typeof globalThis !== "undefined" && typeof globalThis.TMDB_API_KEY === "string" && globalThis.TMDB_API_KEY.trim()) {
        return globalThis.TMDB_API_KEY.trim();
      }
      if (typeof process !== "undefined" && process && process.env && typeof process.env.TMDB_API_KEY === "string" && process.env.TMDB_API_KEY.trim()) {
        return process.env.TMDB_API_KEY.trim();
      }
      return "";
    }
    function fetchJson(_x, _x2, _x3) {
      return _fetchJson.apply(this, arguments);
    }
    function _fetchJson() {
      _fetchJson = _asyncToGenerator(function* (url, headers, timeoutMs) {
        const fetchOptions = {
          method: "GET",
          headers: Object.assign({
            "User-Agent": DEFAULT_UA,
            Accept: "application/json"
          }, headers || {})
        };
        let timer = null;
        if (typeof AbortController !== "undefined" && timeoutMs > 0) {
          const controller = new AbortController();
          fetchOptions.signal = controller.signal;
          timer = setTimeout(function () {
            controller.abort();
          }, timeoutMs);
        }
        try {
          const res = yield fetch(url, fetchOptions);
          if (!res.ok) return null;
          return yield res.json();
        } catch (e) {
          return null;
        } finally {
          if (timer) clearTimeout(timer);
        }
      });
      return _fetchJson.apply(this, arguments);
    }
    function fetchFromTmdbApi(_x4, _x5, _x6) {
      return _fetchFromTmdbApi.apply(this, arguments);
    }
    function _fetchFromTmdbApi() {
      _fetchFromTmdbApi = _asyncToGenerator(function* (tmdbId, mediaType, apiKey) {
        const endpointType = mediaType === "movie" ? "movie" : "tv";
        const url = `${TMDB_API_BASE}/${endpointType}/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&language=pl-PL`;
        const data = yield fetchJson(url, null, 7e3);
        if (!data || !data.id) return null;
        const plTitle = (data.title || data.name || "").trim() || null;
        const originalTitle = (data.original_title || data.original_name || "").trim() || null;
        const year = extractYear(data.release_date || data.first_air_date);
        return {
          tmdbId: String(tmdbId),
          mediaType: endpointType,
          plTitle,
          originalTitle,
          year,
          imdbId: data.imdb_id || null,
          source: "tmdb-api"
        };
      });
      return _fetchFromTmdbApi.apply(this, arguments);
    }
    function fetchFromElfhosted(_x7, _x8) {
      return _fetchFromElfhosted.apply(this, arguments);
    }
    function _fetchFromElfhosted() {
      _fetchFromElfhosted = _asyncToGenerator(function* (tmdbId, mediaType) {
        const stremioType = mediaType === "movie" ? "movie" : "series";
        const idPart = encodeURIComponent(`tmdb:${tmdbId}`);
        const plUrl = `${ELFHOSTED_BASE}/${ELFHOSTED_PL_CONFIG}/meta/${stremioType}/${idPart}.json`;
        const enUrl = `${ELFHOSTED_BASE}/meta/${stremioType}/${idPart}.json`;
        const results = yield Promise.all([fetchJson(plUrl, null, 7e3), fetchJson(enUrl, null, 7e3)]);
        const plMeta = results[0] && results[0].meta ? results[0].meta : null;
        const enMeta = results[1] && results[1].meta ? results[1].meta : null;
        if (!plMeta && !enMeta) return null;
        const plTitle = (plMeta && plMeta.name ? String(plMeta.name).trim() : "") || null;
        const enTitle = (enMeta && enMeta.name ? String(enMeta.name).trim() : "") || null;
        const country = plMeta && plMeta.country || enMeta && enMeta.country || "";
        const isPolishOrigin = /poland|polska/i.test(String(country));
        const originalTitle = isPolishOrigin ? plTitle || enTitle : enTitle || plTitle;
        const altTitle = isPolishOrigin && enTitle && enTitle !== plTitle ? enTitle : null;
        const year = extractYear(plMeta && (plMeta.releaseInfo || plMeta.year) || enMeta && (enMeta.releaseInfo || enMeta.year));
        const imdbId = plMeta && plMeta.imdb_id || enMeta && enMeta.imdb_id || null;
        return {
          tmdbId: String(tmdbId),
          mediaType: mediaType === "movie" ? "movie" : "tv",
          plTitle: plTitle || originalTitle,
          originalTitle,
          altTitle,
          year,
          imdbId,
          source: "tmdb-elfhosted"
        };
      });
      return _fetchFromElfhosted.apply(this, arguments);
    }
    function fetchFromWikidata(_x9, _x0) {
      return _fetchFromWikidata.apply(this, arguments);
    }
    function _fetchFromWikidata() {
      _fetchFromWikidata = _asyncToGenerator(function* (tmdbId, mediaType) {
        const prop = mediaType === "movie" ? "P4947" : "P4983";
        const safeId = String(tmdbId).replace(/[^0-9]/g, "");
        if (!safeId) return null;
        const sparql = `SELECT ?plLabel ?enLabel ?origTitle ?pubDate ?startDate WHERE { ?item wdt:${prop} "${safeId}" . OPTIONAL { ?item rdfs:label ?plLabel . FILTER(LANG(?plLabel) = "pl") } OPTIONAL { ?item rdfs:label ?enLabel . FILTER(LANG(?enLabel) = "en") } OPTIONAL { ?item wdt:P1476 ?origTitle . } OPTIONAL { ?item wdt:P577 ?pubDate . } OPTIONAL { ?item wdt:P580 ?startDate . } } LIMIT 3`;
        const url = `${WIKIDATA_SPARQL}?format=json&query=${encodeURIComponent(sparql)}`;
        const data = yield fetchJson(url, {
          "User-Agent": "NuvioLocalProvidersPL/1.0",
          Accept: "application/sparql-results+json"
        }, 7e3);
        const bindings = data && data.results && data.results.bindings;
        if (!Array.isArray(bindings) || bindings.length === 0) return null;
        const row = bindings[0];
        const plTitle = row.plLabel && row.plLabel.value || null;
        const originalTitle = row.origTitle && row.origTitle.value || row.enLabel && row.enLabel.value || plTitle;
        const year = extractYear(row.startDate && row.startDate.value || row.pubDate && row.pubDate.value);
        if (!plTitle && !originalTitle) return null;
        return {
          tmdbId: String(tmdbId),
          mediaType: mediaType === "movie" ? "movie" : "tv",
          plTitle: plTitle || originalTitle,
          originalTitle: originalTitle || plTitle,
          year,
          imdbId: null,
          source: "wikidata"
        };
      });
      return _fetchFromWikidata.apply(this, arguments);
    }
    function getTmdbMeta(_x1, _x10, _x11) {
      return _getTmdbMeta.apply(this, arguments);
    }
    function _getTmdbMeta() {
      _getTmdbMeta = _asyncToGenerator(function* (tmdbId, mediaType, options) {
        const normalizedType = mediaType === "movie" ? "movie" : "tv";
        const idStr = String(tmdbId || "").trim();
        const opts = options || {};
        if (!idStr) {
          return {
            tmdbId: "",
            mediaType: normalizedType,
            plTitle: null,
            originalTitle: null,
            year: null,
            imdbId: null,
            source: "fallback"
          };
        }
        const apiKey = getConfiguredApiKey(opts.apiKey);
        if (apiKey) {
          const fromApi = yield fetchFromTmdbApi(idStr, normalizedType, apiKey);
          if (fromApi && (fromApi.plTitle || fromApi.originalTitle)) {
            return fromApi;
          }
        }
        const fromElf = yield fetchFromElfhosted(idStr, normalizedType);
        if (fromElf && (fromElf.plTitle || fromElf.originalTitle)) {
          return fromElf;
        }
        const fromWiki = yield fetchFromWikidata(idStr, normalizedType);
        if (fromWiki && (fromWiki.plTitle || fromWiki.originalTitle)) {
          return fromWiki;
        }
        return {
          tmdbId: idStr,
          mediaType: normalizedType,
          plTitle: opts.fallbackTitle || null,
          originalTitle: opts.fallbackOriginalTitle || opts.fallbackTitle || null,
          year: extractYear(opts.fallbackYear),
          imdbId: null,
          source: "fallback"
        };
      });
      return _getTmdbMeta.apply(this, arguments);
    }
    module2.exports = {
      getTmdbMeta,
      extractYear
    };
  }
});
var require_search = __commonJS({
  "src/virpe/search.js"(exports2, module2) {
    "use strict";

    var {
      getTmdbMeta
    } = require_tmdb();
    var BASE_URL = "https://virpe.cc";
    var USER_AGENT = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
    var POLISH_CHAR_MAP = {
      ą: "a",
      ć: "c",
      ę: "e",
      ł: "l",
      ń: "n",
      ó: "o",
      ś: "s",
      ź: "z",
      ż: "z",
      Ą: "a",
      Ć: "c",
      Ę: "e",
      Ł: "l",
      Ń: "n",
      Ó: "o",
      Ś: "s",
      Ź: "z",
      Ż: "z"
    };
    var KNOWN_HOSTER_PATTERNS = [{
      re: /vidmoly\./i,
      name: "Vidmoly"
    }, {
      re: /voe\./i,
      name: "Voe"
    }, {
      re: /vidara\./i,
      name: "Vidara"
    }, {
      re: /vidneo\./i,
      name: "Vidneo"
    }, {
      re: /pixeldrain\./i,
      name: "Pixeldrain"
    }, {
      re: /streamlyplayero\.|filemoon\./i,
      name: "Streamlyplayero"
    }, {
      re: /dood|d000d|d0o0d|do0od|ds2play|myvidplay/i,
      name: "Doodstream"
    }, {
      re: /luluvdo\.|lulustream\.|luluvid\./i,
      name: "Luluvdo"
    }, {
      re: /savefiles\./i,
      name: "Savefiles"
    }, {
      re: /veev\./i,
      name: "Veev"
    }];
    function stripDiacritics(str) {
      return String(str || "").replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
        return POLISH_CHAR_MAP[ch] || ch;
      });
    }
    function normalizeText(str) {
      return stripDiacritics(str).toLowerCase().replace(/['"`’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    }
    function slugify(str) {
      return stripDiacritics(str).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    }
    function extractDomain(urlStr) {
      const m = String(urlStr || "").match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i);
      return m ? m[1].toLowerCase() : "";
    }
    function pad2(num) {
      return num < 10 ? "0" + String(num) : String(num);
    }
    function fetchHtml(_x12, _x13) {
      return _fetchHtml.apply(this, arguments);
    }
    function _fetchHtml() {
      _fetchHtml = _asyncToGenerator(function* (url, options) {
        const opts = Object.assign({
          method: "GET",
          headers: {
            "User-Agent": USER_AGENT,
            "Accept-Language": "pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7",
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
          },
          redirect: "follow"
        }, options || {});
        let timer = null;
        if (typeof AbortController !== "undefined") {
          const ctrl = new AbortController();
          opts.signal = ctrl.signal;
          timer = setTimeout(function () {
            ctrl.abort();
          }, 9e3);
        }
        try {
          const res = yield fetch(url, opts);
          if (!res.ok) return null;
          return yield res.text();
        } catch (e) {
          return null;
        } finally {
          if (timer) clearTimeout(timer);
        }
      });
      return _fetchHtml.apply(this, arguments);
    }
    function searchVirpe(_x14) {
      return _searchVirpe.apply(this, arguments);
    }
    function _searchVirpe() {
      _searchVirpe = _asyncToGenerator(function* (query) {
        const trimmed = String(query || "").trim();
        if (!trimmed) return [];
        const body = "searchword=" + encodeURIComponent(trimmed) + "&searchbutton=Go&option=search&Itemid=16";
        const html = yield fetchHtml(`${BASE_URL}/search.html`, {
          method: "POST",
          headers: {
            "User-Agent": USER_AGENT,
            "Accept-Language": "pl-PL,pl;q=0.9",
            "Content-Type": "application/x-www-form-urlencoded",
            Referer: `${BASE_URL}/`
          },
          body
        });
        if (!html) return [];
        const formIdx = html.indexOf('name="searchform"');
        const startIdx = formIdx >= 0 ? html.indexOf("</form>", formIdx) : 0;
        const slice = startIdx >= 0 ? html.slice(startIdx) : html;
        const links = [];
        const seen = {};
        const re = /<a[^>]+href=["'](https?:\/\/virpe\.cc\/[^"']+)["'][^>]*>([\s\S]{0,180}?)<\/a>/gi;
        let m;
        while ((m = re.exec(slice)) !== null) {
          const url = m[1];
          if (seen[url]) continue;
          const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
          if (!text) continue;
          seen[url] = true;
          links.push({
            url,
            text
          });
        }
        return links;
      });
      return _searchVirpe.apply(this, arguments);
    }
    function matchesEpisode(link, targetTitles, sNum, eNum) {
      if (!/\.html$/i.test(link.url)) return false;
      const normText = normalizeText(link.text);
      const urlSlug = link.url.split("/").pop().replace(/\.html$/i, "").toLowerCase();
      const sPad = pad2(sNum);
      const ePad = pad2(eNum);
      for (let i = 0; i < targetTitles.length; i++) {
        const t = targetTitles[i];
        const tSlug = slugify(t);
        if (!t || !tSlug) continue;
        if (sNum === 1) {
          if (normText === `${t} odcinek ${eNum}` || normText === `${t} odcinek ${ePad}` || normText === `${t} 1 odcinek ${eNum}` || normText === `${t} sezon 1 odcinek ${eNum}` || normText === `${t} s01e${ePad}` || urlSlug === `${tSlug}-odcinek-${eNum}` || urlSlug === `${tSlug}-odcinek-${ePad}` || urlSlug === `${tSlug}-1-odcinek-${eNum}` || urlSlug === `${tSlug}-s01e${ePad}`) {
            return true;
          }
        } else {
          if (normText === `${t} ${sNum} odcinek ${eNum}` || normText === `${t} ${sNum} odcinek ${ePad}` || normText === `${t} sezon ${sNum} odcinek ${eNum}` || normText === `${t} s${sPad}e${ePad}` || urlSlug === `${tSlug}-${sNum}-odcinek-${eNum}` || urlSlug === `${tSlug}-${sNum}-odcinek-${ePad}` || urlSlug === `${tSlug}-sezon-${sNum}-odcinek-${eNum}` || urlSlug === `${tSlug}-s${sPad}e${ePad}`) {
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
      const urlSlug = link.url.split("/").pop().replace(/\.html$/i, "").toLowerCase();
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
        if (normText === t || normText.indexOf(`${t} `) === 0 && /^(lektor|napisy|dubbing|pl|hd|1080p|720p|\d{4})\b/.test(normText.slice(t.length + 1)) || urlSlug === tSlug) {
          return true;
        }
      }
      return false;
    }
    function detectLanguageFromPage(html) {
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      const headerText = `${titleMatch ? titleMatch[1] : ""} ${h1Match ? h1Match[1] : ""}`;
      if (/\blektor\b/i.test(headerText)) return "Lektor";
      if (/\bdubbing\b/i.test(headerText)) return "Dubbing";
      if (/\bnapisy\b/i.test(headerText)) return "Napisy PL";
      return "PL";
    }
    function detectQualityFromPage(html, embedUrl) {
      const combined = `${embedUrl} ${(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ""])[1]}`;
      const m = combined.match(/(2160p|4k|1080p|720p|480p)/i);
      if (m) {
        const q = m[1].toLowerCase();
        return q === "4k" ? "2160p" : q;
      }
      return "720p";
    }
    function extractEmbedsFromPage(html, pageUrl) {
      const embeds = [];
      const seen = {};
      const language = detectLanguageFromPage(html);
      const urlRegex = /https?:\/\/[^"'\s<>)]+/gi;
      let m;
      while ((m = urlRegex.exec(html)) !== null) {
        const rawUrl = m[0].replace(/&amp;/g, "&");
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
        if (!/^https?:\/\/[^/]+\/.{3,}/i.test(rawUrl)) continue;
        seen[rawUrl] = true;
        embeds.push({
          embedUrl: rawUrl,
          hoster: matchedHoster,
          hosterDomain: domain,
          quality: detectQualityFromPage(html, rawUrl),
          language,
          pageReferer: pageUrl,
          source: "virpe.cc"
        });
      }
      return embeds;
    }
    function fetchEmbeds2(_x15, _x16, _x17, _x18, _x19) {
      return _fetchEmbeds.apply(this, arguments);
    }
    function _fetchEmbeds() {
      _fetchEmbeds = _asyncToGenerator(function* (tmdbId, mediaType, season, episode, options) {
        const normalizedType = mediaType === "movie" ? "movie" : "tv";
        const meta = yield getTmdbMeta(tmdbId, normalizedType, options);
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
        const sNum = normalizedType === "tv" ? parseInt(season, 10) : null;
        const eNum = normalizedType === "tv" ? parseInt(episode, 10) : null;
        if (normalizedType === "tv" && (!sNum || !eNum || sNum < 1 || eNum < 1)) {
          return [];
        }
        let matchedPageUrl = null;
        for (let qIdx = 0; qIdx < queries.length; qIdx++) {
          const links = yield searchVirpe(queries[qIdx]);
          if (links.length === 0) continue;
          if (normalizedType === "tv") {
            const directEp = links.find(function (l) {
              return matchesEpisode(l, targetTitles, sNum, eNum);
            });
            if (directEp) {
              matchedPageUrl = directEp.url;
              break;
            }
            const seriesFolder = links.find(function (l) {
              if (!/\/$/.test(l.url)) return false;
              const nt = normalizeText(l.text);
              return targetTitles.indexOf(nt) !== -1;
            });
            if (seriesFolder) {
              const folderHtml = yield fetchHtml(seriesFolder.url);
              if (folderHtml) {
                const folderLinks = [];
                const re = /<a[^>]+href=["'](https?:\/\/virpe\.cc\/[^"']+\.html)["'][^>]*>([\s\S]{0,180}?)<\/a>/gi;
                let m;
                while ((m = re.exec(folderHtml)) !== null) {
                  folderLinks.push({
                    url: m[1],
                    text: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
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
        const pageHtml = yield fetchHtml(matchedPageUrl);
        if (!pageHtml) return [];
        return extractEmbedsFromPage(pageHtml, matchedPageUrl);
      });
      return _fetchEmbeds.apply(this, arguments);
    }
    module2.exports = {
      fetchEmbeds: fetchEmbeds2,
      extractEmbedsFromPage,
      matchesEpisode,
      matchesMovie
    };
  }
});
var require_utils = __commonJS({
  "src/shared/resolvers/utils.js"(exports2, module2) {
    "use strict";

    var DEFAULT_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
    function extractDomain(urlStr) {
      const m = String(urlStr || "").match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i);
      return m ? m[1].toLowerCase() : "";
    }
    function extractOrigin(urlStr) {
      const m = String(urlStr || "").match(/^(https?:\/\/[^/?#]+)/i);
      return m ? m[1] : "";
    }
    function isChallengeResponse(status, headers, body) {
      const cfMit = headers && typeof headers.get === "function" ? headers.get("cf-mitigated") : "";
      if (cfMit) return true;
      if (status === 403 || status === 503) {
        if (/Just a moment|cf-challenge|challenge-platform|__cf_chl_|ddos-guard/i.test(body || "")) {
          return true;
        }
      }
      if (/challenges\.cloudflare\.com\/turnstile|cf-turnstile|captcha-gate__panel/i.test(body || "")) {
        return true;
      }
      return false;
    }
    function detectQualityFromText(text, fallback) {
      const m = String(text || "").match(/(2160p|4k|1080p|720p|480p|360p)/i);
      if (m) {
        const q = m[1].toLowerCase();
        return q === "4k" ? "2160p" : q;
      }
      return fallback || "HD";
    }
    function withTimeout(promise, timeoutMs) {
      const ms = typeof timeoutMs === "number" && timeoutMs > 0 ? timeoutMs : 8e3;
      let timer = null;
      const timeoutPromise = new Promise(function (resolve) {
        timer = setTimeout(function () {
          resolve(null);
        }, ms);
      });
      return Promise.race([Promise.resolve(promise).then(function (val) {
        if (timer) clearTimeout(timer);
        return val;
      }).catch(function () {
        if (timer) clearTimeout(timer);
        return null;
      }), timeoutPromise]);
    }
    function fetchText(_x20, _x21, _x22) {
      return _fetchText.apply(this, arguments);
    }
    function _fetchText() {
      _fetchText = _asyncToGenerator(function* (url, headers, timeoutMs) {
        const reqHeaders = Object.assign({
          "User-Agent": DEFAULT_UA,
          "Accept-Language": "pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        }, headers || {});
        const opts = {
          method: "GET",
          headers: reqHeaders,
          redirect: "follow"
        };
        let timer = null;
        if (typeof AbortController !== "undefined" && timeoutMs > 0) {
          const ctrl = new AbortController();
          opts.signal = ctrl.signal;
          timer = setTimeout(function () {
            ctrl.abort();
          }, timeoutMs);
        }
        try {
          const res = yield fetch(url, opts);
          const text = yield res.text();
          return {
            ok: res.ok,
            status: res.status,
            url: res.url || url,
            headers: res.headers,
            text
          };
        } catch (e) {
          return null;
        } finally {
          if (timer) clearTimeout(timer);
        }
      });
      return _fetchText.apply(this, arguments);
    }
    function runWithConcurrency(_x23, _x24, _x25) {
      return _runWithConcurrency.apply(this, arguments);
    }
    function _runWithConcurrency() {
      _runWithConcurrency = _asyncToGenerator(function* (items, concurrency, workerFn) {
        if (!Array.isArray(items) || items.length === 0) return [];
        const limit = Math.max(1, Math.min(concurrency || 4, items.length));
        const results = new Array(items.length);
        let nextIndex = 0;
        function worker() {
          return _worker.apply(this, arguments);
        }
        function _worker() {
          _worker = _asyncToGenerator(function* () {
            while (nextIndex < items.length) {
              const current = nextIndex;
              nextIndex += 1;
              try {
                results[current] = yield workerFn(items[current], current);
              } catch (e) {
                results[current] = null;
              }
            }
          });
          return _worker.apply(this, arguments);
        }
        const workers = [];
        for (let i = 0; i < limit; i++) {
          workers.push(worker());
        }
        yield Promise.all(workers);
        return results;
      });
      return _runWithConcurrency.apply(this, arguments);
    }
    function randomAlnum(length) {
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
      let out = "";
      for (let i = 0; i < length; i++) {
        out += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      return out;
    }
    module2.exports = {
      DEFAULT_UA,
      extractDomain,
      extractOrigin,
      isChallengeResponse,
      detectQualityFromText,
      withTimeout,
      fetchText,
      runWithConcurrency,
      randomAlnum
    };
  }
});
var require_vidneo = __commonJS({
  "src/shared/resolvers/vidneo.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      extractOrigin,
      isChallengeResponse,
      detectQualityFromText,
      fetchText
    } = require_utils();
    function resolveVidneo(_x26, _x27) {
      return _resolveVidneo.apply(this, arguments);
    }
    function _resolveVidneo() {
      _resolveVidneo = _asyncToGenerator(function* (embedUrl, parentReferer) {
        const res = yield fetchText(embedUrl, {
          Referer: parentReferer || "https://obejrzyj.to/"
        }, 7e3);
        if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
          return null;
        }
        const html = res.text;
        const origin = extractOrigin(res.url) || "https://vidneo.cc";
        const m3u8Match = html.match(/https?:\/\/[^"'\\\s<>]+\.m3u8(?:\?[^"'\\\s<>]*)?/i);
        if (!m3u8Match) {
          return null;
        }
        const streamUrl = m3u8Match[0].replace(/\\\//g, "/");
        const titleMatch = html.match(/\\"title\\":\\"([^\\"]+)\\"/) || html.match(/"title":"([^"]+)"/);
        const quality = detectQualityFromText(titleMatch ? titleMatch[1] : html, "1080p");
        return {
          url: streamUrl,
          quality,
          headers: {
            "User-Agent": DEFAULT_UA,
            Referer: `${origin}/`
          }
        };
      });
      return _resolveVidneo.apply(this, arguments);
    }
    module2.exports = {
      resolveVidneo
    };
  }
});
var require_unpacker = __commonJS({
  "src/shared/resolvers/unpacker.js"(exports2, module2) {
    "use strict";

    var B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
    function base64Decode(input) {
      const str = String(input || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
      const padded = str.length % 4 === 0 ? str : str + "====".slice(str.length % 4);
      let out = "";
      let i = 0;
      while (i < padded.length) {
        const enc1 = B64_CHARS.indexOf(padded.charAt(i++));
        const enc2 = B64_CHARS.indexOf(padded.charAt(i++));
        const enc3 = B64_CHARS.indexOf(padded.charAt(i++));
        const enc4 = B64_CHARS.indexOf(padded.charAt(i++));
        if (enc1 < 0 || enc2 < 0) break;
        const chr1 = enc1 << 2 | enc2 >> 4;
        const chr2 = (enc2 & 15) << 4 | enc3 >> 2;
        const chr3 = (enc3 & 3) << 6 | enc4;
        out += String.fromCharCode(chr1);
        if (enc3 !== 64 && enc3 >= 0) out += String.fromCharCode(chr2);
        if (enc4 !== 64 && enc4 >= 0) out += String.fromCharCode(chr3);
      }
      return out;
    }
    function xorDecode(dataStr, keyStr) {
      const data = String(dataStr || "");
      const key = String(keyStr || "");
      if (!key) return data;
      let out = "";
      for (let i = 0; i < data.length; i++) {
        out += String.fromCharCode(data.charCodeAt(i) ^ key.charCodeAt(i % key.length));
      }
      return out;
    }
    function encodeBase(c, radix) {
      const first = c < radix ? "" : encodeBase(Math.floor(c / radix), radix);
      const rem = c % radix;
      const digit = rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36);
      return first + digit;
    }
    function unescapeJsString(str) {
      return String(str || "").replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    }
    function unpackSinglePacker(payload, radix, count, symtab) {
      const dict = {};
      let c = count;
      while (c--) {
        const token = encodeBase(c, radix);
        dict[token] = symtab[c] || token;
      }
      return payload.replace(/\b\w+\b/g, function (word) {
        return Object.prototype.hasOwnProperty.call(dict, word) ? dict[word] : word;
      });
    }
    function unpackAllPacker(source) {
      if (typeof source !== "string" || source.indexOf("function(p,a,c,k,e,") === -1) {
        return [];
      }
      const unpackedList = [];
      const regex = /function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\}\(\s*'((?:\\'|[^'])*)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'((?:\\'|[^'])*)'\.split\(\s*'\|'\s*\)/g;
      let match;
      while ((match = regex.exec(source)) !== null) {
        const payload = unescapeJsString(match[1]);
        const radix = parseInt(match[2], 10);
        const count = parseInt(match[3], 10);
        const symtab = unescapeJsString(match[4]).split("|");
        if (radix >= 2 && radix <= 62 && count >= 0) {
          unpackedList.push(unpackSinglePacker(payload, radix, count, symtab));
        }
      }
      return unpackedList;
    }
    function extractStreamUrlFromText(text) {
      if (typeof text !== "string" || !text) return null;
      const hlsMatch = text.match(/https?:\/\/[^"'\\\s<>]+?\.m3u8(?:\?[^"'\\\s<>]*)?/i);
      if (hlsMatch) {
        return hlsMatch[0].replace(/\\\//g, "/");
      }
      const mp4Match = text.match(/https?:\/\/[^"'\\\s<>]+?\.mp4(?:\?[^"'\\\s<>]*)?/i);
      if (mp4Match) {
        return mp4Match[0].replace(/\\\//g, "/");
      }
      return null;
    }
    module2.exports = {
      base64Decode,
      xorDecode,
      unpackAllPacker,
      extractStreamUrlFromText
    };
  }
});
var require_streamlyplayero = __commonJS({
  "src/shared/resolvers/streamlyplayero.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      extractOrigin,
      isChallengeResponse,
      detectQualityFromText,
      fetchText
    } = require_utils();
    var {
      unpackAllPacker,
      extractStreamUrlFromText
    } = require_unpacker();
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
    function resolveStreamlyplayero(_x28, _x29) {
      return _resolveStreamlyplayero.apply(this, arguments);
    }
    function _resolveStreamlyplayero() {
      _resolveStreamlyplayero = _asyncToGenerator(function* (embedUrl, parentReferer) {
        const res = yield fetchText(embedUrl, {
          Referer: parentReferer || "https://obejrzyj.to/"
        }, 7e3);
        if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
          return null;
        }
        const origin = extractOrigin(res.url) || "https://streamlyplayero.online";
        const directUrl = extractStreamFromHtml(res.text);
        if (directUrl) {
          return {
            url: directUrl,
            quality: detectQualityFromText(embedUrl + " " + res.text, "1080p"),
            headers: {
              "User-Agent": DEFAULT_UA,
              Referer: `${origin}/`
            }
          };
        }
        const iframeMatch = res.text.match(/<iframe[^>]+src=["'](https?:\/\/[^"']+)["']/i);
        if (!iframeMatch) {
          return null;
        }
        const iframeUrl = iframeMatch[1];
        const iframeRes = yield fetchText(iframeUrl, {
          Referer: res.url
        }, 7e3);
        if (!iframeRes || !iframeRes.ok || isChallengeResponse(iframeRes.status, iframeRes.headers, iframeRes.text)) {
          return null;
        }
        const iframeOrigin = extractOrigin(iframeRes.url) || origin;
        const iframeStream = extractStreamFromHtml(iframeRes.text);
        if (iframeStream) {
          return {
            url: iframeStream,
            quality: detectQualityFromText(iframeUrl + " " + iframeRes.text, "1080p"),
            headers: {
              "User-Agent": DEFAULT_UA,
              Referer: `${iframeOrigin}/`
            }
          };
        }
        return null;
      });
      return _resolveStreamlyplayero.apply(this, arguments);
    }
    module2.exports = {
      resolveStreamlyplayero
    };
  }
});
var require_doodstream = __commonJS({
  "src/shared/resolvers/doodstream.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      extractOrigin,
      isChallengeResponse,
      detectQualityFromText,
      fetchText,
      randomAlnum
    } = require_utils();
    function resolveDoodstream(_x30, _x31) {
      return _resolveDoodstream.apply(this, arguments);
    }
    function _resolveDoodstream() {
      _resolveDoodstream = _asyncToGenerator(function* (embedUrl, parentReferer) {
        const res = yield fetchText(embedUrl, {
          Referer: parentReferer || ""
        }, 7e3);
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
        const tokenMatch = html.match(/[?&]token=([a-zA-Z0-9_-]+)/) || html.match(/makePlay[\s\S]{0,200}?token=([a-zA-Z0-9_-]+)/);
        const token = tokenMatch ? tokenMatch[1] : passPath.split("/").pop();
        const passRes = yield fetchText(`${mirrorOrigin}${passPath}`, {
          Referer: finalUrl,
          "X-Requested-With": "XMLHttpRequest"
        }, 7e3);
        if (!passRes || !passRes.ok) {
          return null;
        }
        const baseStreamUrl = String(passRes.text || "").trim();
        if (!/^https?:\/\//i.test(baseStreamUrl)) {
          return null;
        }
        const finalStreamUrl = `${baseStreamUrl}${randomAlnum(10)}?token=${encodeURIComponent(token)}&expiry=${Date.now()}`;
        const quality = detectQualityFromText(html, "720p");
        return {
          url: finalStreamUrl,
          quality,
          headers: {
            "User-Agent": DEFAULT_UA,
            Referer: `${mirrorOrigin}/`
          }
        };
      });
      return _resolveDoodstream.apply(this, arguments);
    }
    module2.exports = {
      resolveDoodstream
    };
  }
});
var require_luluvdo = __commonJS({
  "src/shared/resolvers/luluvdo.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      extractOrigin,
      isChallengeResponse,
      detectQualityFromText,
      fetchText
    } = require_utils();
    var {
      unpackAllPacker,
      extractStreamUrlFromText
    } = require_unpacker();
    function resolveLuluvdo(_x32, _x33) {
      return _resolveLuluvdo.apply(this, arguments);
    }
    function _resolveLuluvdo() {
      _resolveLuluvdo = _asyncToGenerator(function* (embedUrl, parentReferer) {
        const res = yield fetchText(embedUrl, {
          Referer: parentReferer || ""
        }, 7e3);
        if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
          return null;
        }
        const html = res.text;
        const origin = extractOrigin(res.url) || "https://luluvdo.com";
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
          quality: detectQualityFromText(html, "720p"),
          headers: {
            "User-Agent": DEFAULT_UA,
            Referer: `${origin}/`
          }
        };
      });
      return _resolveLuluvdo.apply(this, arguments);
    }
    module2.exports = {
      resolveLuluvdo
    };
  }
});
var require_savefiles = __commonJS({
  "src/shared/resolvers/savefiles.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      extractOrigin,
      isChallengeResponse,
      detectQualityFromText,
      fetchText
    } = require_utils();
    var {
      unpackAllPacker,
      extractStreamUrlFromText
    } = require_unpacker();
    function resolveSavefiles(_x34, _x35) {
      return _resolveSavefiles.apply(this, arguments);
    }
    function _resolveSavefiles() {
      _resolveSavefiles = _asyncToGenerator(function* (embedUrl, parentReferer) {
        const res = yield fetchText(embedUrl, {
          Referer: parentReferer || ""
        }, 7e3);
        if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
          return null;
        }
        const html = res.text;
        const origin = extractOrigin(res.url) || "https://savefiles.com";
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
          quality: detectQualityFromText(html, "1080p"),
          headers: {
            "User-Agent": DEFAULT_UA,
            Referer: `${origin}/`
          }
        };
      });
      return _resolveSavefiles.apply(this, arguments);
    }
    module2.exports = {
      resolveSavefiles
    };
  }
});
var require_veev = __commonJS({
  "src/shared/resolvers/veev.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      extractOrigin,
      isChallengeResponse,
      detectQualityFromText,
      fetchText
    } = require_utils();
    var {
      base64Decode,
      xorDecode,
      unpackAllPacker,
      extractStreamUrlFromText
    } = require_unpacker();
    function tryDecodeVeevConfig(html) {
      const direct = extractStreamUrlFromText(html);
      if (direct) return direct;
      const unpacked = unpackAllPacker(html);
      for (let i = 0; i < unpacked.length; i++) {
        const found = extractStreamUrlFromText(unpacked[i]);
        if (found) return found;
      }
      const b64Matches = html.match(/(?:atob|decode)\(\s*["']([A-Za-z0-9+/=_-]{24,})["']\s*\)/g) || [];
      for (let i = 0; i < b64Matches.length; i++) {
        const inner = b64Matches[i].match(/["']([A-Za-z0-9+/=_-]{24,})["']/);
        if (!inner) continue;
        const decoded = base64Decode(inner[1]);
        const url = extractStreamUrlFromText(decoded);
        if (url) return url;
      }
      const xorMatch = html.match(/"data"\s*:\s*"([A-Za-z0-9+/=_-]{24,})"\s*,\s*"key"\s*:\s*"([^"]+)"/);
      if (xorMatch) {
        const raw = base64Decode(xorMatch[1]);
        const xored = xorDecode(raw, xorMatch[2]);
        const url = extractStreamUrlFromText(xored);
        if (url) return url;
      }
      return null;
    }
    function resolveVeev(_x36, _x37) {
      return _resolveVeev.apply(this, arguments);
    }
    function _resolveVeev() {
      _resolveVeev = _asyncToGenerator(function* (embedUrl, parentReferer) {
        const res = yield fetchText(embedUrl, {
          Referer: parentReferer || ""
        }, 7e3);
        if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
          return null;
        }
        const origin = extractOrigin(res.url) || "https://veev.to";
        const streamUrl = tryDecodeVeevConfig(res.text);
        if (!streamUrl) return null;
        return {
          url: streamUrl,
          quality: detectQualityFromText(res.text, "720p"),
          headers: {
            "User-Agent": DEFAULT_UA,
            Referer: `${origin}/`
          }
        };
      });
      return _resolveVeev.apply(this, arguments);
    }
    module2.exports = {
      resolveVeev,
      tryDecodeVeevConfig
    };
  }
});
var require_pixeldrain = __commonJS({
  "src/shared/resolvers/pixeldrain.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      detectQualityFromText,
      fetchText
    } = require_utils();
    function resolvePixeldrain(_x38) {
      return _resolvePixeldrain.apply(this, arguments);
    }
    function _resolvePixeldrain() {
      _resolvePixeldrain = _asyncToGenerator(function* (embedUrl) {
        const match = String(embedUrl || "").match(/pixeldrain\.(?:com|net)\/(?:u|e|api\/file)\/([a-zA-Z0-9_-]+)/i);
        if (!match) return null;
        const fileId = match[1];
        const infoUrl = `https://pixeldrain.com/api/file/${fileId}/info`;
        const streamUrl = `https://pixeldrain.com/api/file/${fileId}`;
        let quality = "1080p";
        const infoRes = yield fetchText(infoUrl, {
          Accept: "application/json"
        }, 6e3);
        if (infoRes && infoRes.ok) {
          try {
            const info = JSON.parse(infoRes.text);
            if (info && info.success === false) return null;
            if (info && info.name) {
              quality = detectQualityFromText(info.name, "1080p");
            }
          } catch (e) {}
        } else if (infoRes && infoRes.status === 404) {
          return null;
        }
        return {
          url: streamUrl,
          quality,
          headers: {
            "User-Agent": DEFAULT_UA,
            Referer: "https://pixeldrain.com/"
          }
        };
      });
      return _resolvePixeldrain.apply(this, arguments);
    }
    module2.exports = {
      resolvePixeldrain
    };
  }
});
var require_vidmoly = __commonJS({
  "src/shared/resolvers/vidmoly.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      extractOrigin,
      isChallengeResponse,
      detectQualityFromText,
      fetchText
    } = require_utils();
    var {
      unpackAllPacker,
      extractStreamUrlFromText
    } = require_unpacker();
    function resolveVidmoly(_x39, _x40) {
      return _resolveVidmoly.apply(this, arguments);
    }
    function _resolveVidmoly() {
      _resolveVidmoly = _asyncToGenerator(function* (embedUrl, parentReferer) {
        const res = yield fetchText(embedUrl, {
          Referer: parentReferer || ""
        }, 7e3);
        if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
          return null;
        }
        const html = res.text;
        const origin = extractOrigin(res.url) || "https://vidmoly.biz";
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
          quality: detectQualityFromText(html, "720p"),
          headers: {
            "User-Agent": DEFAULT_UA,
            Referer: `${origin}/`
          }
        };
      });
      return _resolveVidmoly.apply(this, arguments);
    }
    module2.exports = {
      resolveVidmoly
    };
  }
});
var require_voe = __commonJS({
  "src/shared/resolvers/voe.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      extractOrigin,
      isChallengeResponse,
      detectQualityFromText,
      fetchText
    } = require_utils();
    var {
      base64Decode,
      extractStreamUrlFromText
    } = require_unpacker();
    var VOE_TOKENS = ["@$", "^^", "~@", "%?", "*~", "!!", "#&"];
    function rot13(str) {
      return String(str || "").replace(/[a-zA-Z]/g, function (c) {
        const base = c <= "Z" ? 65 : 97;
        return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base);
      });
    }
    function decodeVoeJsonPayload(encoded) {
      try {
        let s = rot13(encoded);
        for (let i = 0; i < VOE_TOKENS.length; i++) {
          s = s.split(VOE_TOKENS[i]).join("");
        }
        const firstB64 = base64Decode(s);
        let shifted = "";
        for (let i = 0; i < firstB64.length; i++) {
          shifted += String.fromCharCode(firstB64.charCodeAt(i) - 3);
        }
        const reversed = shifted.split("").reverse().join("");
        const jsonStr = base64Decode(reversed);
        return JSON.parse(jsonStr);
      } catch (e) {
        return null;
      }
    }
    function resolveVoe(_x41, _x42) {
      return _resolveVoe.apply(this, arguments);
    }
    function _resolveVoe() {
      _resolveVoe = _asyncToGenerator(function* (embedUrl, parentReferer) {
        const firstRes = yield fetchText(embedUrl, {
          Referer: parentReferer || ""
        }, 7e3);
        if (!firstRes || !firstRes.ok || isChallengeResponse(firstRes.status, firstRes.headers, firstRes.text)) {
          return null;
        }
        let html = firstRes.text;
        let finalUrl = firstRes.url || embedUrl;
        const jsRedirect = html.match(/window\.location\.href\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
        if (jsRedirect && jsRedirect[1] !== finalUrl) {
          const mirrorRes = yield fetchText(jsRedirect[1], {
            Referer: finalUrl
          }, 7e3);
          if (!mirrorRes || !mirrorRes.ok || isChallengeResponse(mirrorRes.status, mirrorRes.headers, mirrorRes.text)) {
            return null;
          }
          html = mirrorRes.text;
          finalUrl = mirrorRes.url || jsRedirect[1];
        }
        const origin = extractOrigin(finalUrl) || "https://voe.sx";
        const jsonTag = html.match(/<script\s+type=["']application\/json["'][^>]*>\s*\[\s*"([^"]+)"\s*\]\s*<\/script>/i);
        if (jsonTag) {
          const decoded = decodeVoeJsonPayload(jsonTag[1]);
          const streamUrl = decoded && (decoded.source || decoded.direct_access_url);
          if (streamUrl && /^https?:\/\//i.test(streamUrl)) {
            return {
              url: streamUrl,
              quality: detectQualityFromText(decoded && decoded.title || html, "720p"),
              headers: {
                "User-Agent": DEFAULT_UA,
                Referer: `${origin}/`
              }
            };
          }
        }
        const hlsB64 = html.match(/['"]hls['"]\s*:\s*['"]([A-Za-z0-9+/=_-]{20,})['"]/i);
        if (hlsB64) {
          const decodedUrl = base64Decode(hlsB64[1]);
          if (/^https?:\/\//i.test(decodedUrl)) {
            return {
              url: decodedUrl,
              quality: detectQualityFromText(html, "720p"),
              headers: {
                "User-Agent": DEFAULT_UA,
                Referer: `${origin}/`
              }
            };
          }
        }
        const direct = extractStreamUrlFromText(html);
        if (direct) {
          return {
            url: direct,
            quality: detectQualityFromText(html, "720p"),
            headers: {
              "User-Agent": DEFAULT_UA,
              Referer: `${origin}/`
            }
          };
        }
        return null;
      });
      return _resolveVoe.apply(this, arguments);
    }
    module2.exports = {
      resolveVoe,
      decodeVoeJsonPayload
    };
  }
});
var require_vidara = __commonJS({
  "src/shared/resolvers/vidara.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      extractOrigin,
      isChallengeResponse,
      detectQualityFromText,
      fetchText
    } = require_utils();
    function resolveVidara(_x43, _x44) {
      return _resolveVidara.apply(this, arguments);
    }
    function _resolveVidara() {
      _resolveVidara = _asyncToGenerator(function* (embedUrl, parentReferer) {
        const firstRes = yield fetchText(embedUrl, {
          Referer: parentReferer || ""
        }, 7e3);
        if (!firstRes || !firstRes.ok || isChallengeResponse(firstRes.status, firstRes.headers, firstRes.text)) {
          return null;
        }
        const mirrorMatch = firstRes.text.match(/var\s+MIRROR\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
        const targetUrl = mirrorMatch ? mirrorMatch[1] : firstRes.url || embedUrl;
        const targetOrigin = extractOrigin(targetUrl);
        const codeMatch = targetUrl.match(/\/(?:e|v)\/([a-zA-Z0-9_-]+)/);
        if (!targetOrigin || !codeMatch) {
          return null;
        }
        const filecode = codeMatch[1];
        const opts = {
          method: "POST",
          headers: {
            "User-Agent": DEFAULT_UA,
            "Content-Type": "application/json",
            Accept: "application/json",
            Referer: targetUrl,
            Origin: targetOrigin
          },
          body: JSON.stringify({
            filecode
          })
        };
        let timer = null;
        if (typeof AbortController !== "undefined") {
          const ctrl = new AbortController();
          opts.signal = ctrl.signal;
          timer = setTimeout(function () {
            ctrl.abort();
          }, 7e3);
        }
        try {
          const res = yield fetch(`${targetOrigin}/api/stream`, opts);
          if (!res.ok) return null;
          const data = yield res.json();
          const streamUrl = data && (data.streaming_url || data.url || data.hls || data.file);
          if (!streamUrl || !/^https?:\/\//i.test(streamUrl)) {
            return null;
          }
          return {
            url: streamUrl,
            quality: detectQualityFromText(firstRes.text, "720p"),
            headers: {
              "User-Agent": DEFAULT_UA,
              Referer: `${targetOrigin}/`
            }
          };
        } catch (e) {
          return null;
        } finally {
          if (timer) clearTimeout(timer);
        }
      });
      return _resolveVidara.apply(this, arguments);
    }
    module2.exports = {
      resolveVidara
    };
  }
});
var require_cda = __commonJS({
  "src/shared/resolvers/cda.js"(exports2, module2) {
    "use strict";

    var {
      DEFAULT_UA,
      isChallengeResponse,
      fetchText
    } = require_utils();
    var QUALITY_ORDER = [{
      label: "1080p",
      code: "hd"
    }, {
      label: "720p",
      code: "sd"
    }, {
      label: "480p",
      code: "lq"
    }, {
      label: "360p",
      code: "vl"
    }];
    function decodeCdaFileFallback(encoded) {
      let s = String(encoded || "");
      s = s.replace("_XDDD", "").replace("_CDA", "").replace("_ADC", "").replace("_CXD", "").replace("_QWE", "").replace("_Q5", "").replace("_IKSDE", "");
      try {
        s = decodeURIComponent(s);
      } catch (e) {}
      let out = "";
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        out += c >= 33 && c <= 126 ? String.fromCharCode(33 + (c + 14) % 94) : s.charAt(i);
      }
      const clean = out.replace(".cda.mp4", "").replace(".2cda.pl", ".cda.pl").replace(".3cda.pl", ".cda.pl").replace(/^https?:\/\//i, "");
      return clean ? `https://${clean}.mp4` : null;
    }
    function extractCdaVideoId(embedUrl) {
      const str = String(embedUrl || "");
      const m = str.match(/ebd\.cda\.pl\/\d+x\d+\/([a-z0-9]+)/i) || str.match(/cda\.pl\/video\/([a-z0-9]+)/i);
      return m ? m[1] : null;
    }
    function pickBestQuality(qualitiesObj) {
      if (!qualitiesObj || typeof qualitiesObj !== "object") {
        return {
          label: "720p",
          code: "sd"
        };
      }
      for (let i = 0; i < QUALITY_ORDER.length; i++) {
        const q = QUALITY_ORDER[i];
        if (Object.prototype.hasOwnProperty.call(qualitiesObj, q.label)) {
          return {
            label: q.label,
            code: qualitiesObj[q.label] || q.code
          };
        }
      }
      const keys = Object.keys(qualitiesObj).filter(function (k) {
        return k !== "auto";
      });
      if (keys.length > 0) {
        const last = keys[keys.length - 1];
        return {
          label: last,
          code: qualitiesObj[last]
        };
      }
      return {
        label: "720p",
        code: "sd"
      };
    }
    function resolveCda(_x45, _x46) {
      return _resolveCda.apply(this, arguments);
    }
    function _resolveCda() {
      _resolveCda = _asyncToGenerator(function* (embedUrl, parentReferer) {
        const videoId = extractCdaVideoId(embedUrl);
        if (!videoId) return null;
        const embedPageUrl = `https://ebd.cda.pl/620x368/${videoId}`;
        const res = yield fetchText(embedPageUrl, {
          Referer: parentReferer || "https://www.cda.pl/"
        }, 7e3);
        if (!res || !res.ok || isChallengeResponse(res.status, res.headers, res.text)) {
          return null;
        }
        const pdMatch = res.text.match(/player_data='([^']+)'/i) || res.text.match(/player_data="([^"]+)"/i);
        if (!pdMatch) return null;
        let pd;
        try {
          const jsonText = pdMatch[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
          pd = JSON.parse(jsonText);
        } catch (e) {
          return null;
        }
        const video = pd && pd.video;
        if (!video || !video.id) return null;
        const best = pickBestQuality(video.qualities);
        if (video.ts && video.hash2) {
          const opts = {
            method: "POST",
            headers: {
              "User-Agent": DEFAULT_UA,
              "Content-Type": "application/json",
              Accept: "application/json",
              "X-Requested-With": "XMLHttpRequest",
              Referer: embedPageUrl,
              Origin: "https://ebd.cda.pl"
            },
            body: JSON.stringify({
              jsonrpc: "2.0",
              method: "videoGetLink",
              params: [video.id, best.code, video.ts, video.hash2, {}],
              id: 1
            })
          };
          let timer = null;
          if (typeof AbortController !== "undefined") {
            const ctrl = new AbortController();
            opts.signal = ctrl.signal;
            timer = setTimeout(function () {
              ctrl.abort();
            }, 7e3);
          }
          try {
            const rpcRes = yield fetch("https://www.cda.pl/", opts);
            if (rpcRes.ok) {
              const rpcJson = yield rpcRes.json();
              const respUrl = rpcJson && rpcJson.result && rpcJson.result.resp;
              if (typeof respUrl === "string" && /^https?:\/\//i.test(respUrl)) {
                return {
                  url: respUrl,
                  quality: best.label,
                  headers: {
                    "User-Agent": DEFAULT_UA,
                    Referer: "https://ebd.cda.pl/"
                  }
                };
              }
            }
          } catch (e) {} finally {
            if (timer) clearTimeout(timer);
          }
        }
        if (video.file) {
          const mp4Url = decodeCdaFileFallback(video.file);
          if (mp4Url && /^https?:\/\//i.test(mp4Url)) {
            return {
              url: mp4Url,
              quality: best.label,
              headers: {
                "User-Agent": DEFAULT_UA,
                Referer: "https://ebd.cda.pl/"
              }
            };
          }
        }
        return null;
      });
      return _resolveCda.apply(this, arguments);
    }
    module2.exports = {
      resolveCda,
      extractCdaVideoId
    };
  }
});
var require_resolvers = __commonJS({
  "src/shared/resolvers/index.js"(exports2, module2) {
    "use strict";

    var {
      extractDomain,
      withTimeout,
      runWithConcurrency
    } = require_utils();
    var {
      resolveVidneo
    } = require_vidneo();
    var {
      resolveStreamlyplayero
    } = require_streamlyplayero();
    var {
      resolveDoodstream
    } = require_doodstream();
    var {
      resolveLuluvdo
    } = require_luluvdo();
    var {
      resolveSavefiles
    } = require_savefiles();
    var {
      resolveVeev
    } = require_veev();
    var {
      resolvePixeldrain
    } = require_pixeldrain();
    var {
      resolveVidmoly
    } = require_vidmoly();
    var {
      resolveVoe
    } = require_voe();
    var {
      resolveVidara
    } = require_vidara();
    var {
      resolveCda
    } = require_cda();
    var DEFAULT_TIMEOUT_MS = 8e3;
    var DEFAULT_CONCURRENCY = 4;
    function pickResolver(embedUrl) {
      const domain = extractDomain(embedUrl);
      if (!domain) return null;
      if (/cda\.pl$/i.test(domain)) {
        return resolveCda;
      }
      if (/vidneo\./i.test(domain)) {
        return resolveVidneo;
      }
      if (/vidmoly\./i.test(domain)) {
        return resolveVidmoly;
      }
      if (/voe\./i.test(domain)) {
        return resolveVoe;
      }
      if (/vidara\./i.test(domain)) {
        return resolveVidara;
      }
      if (/pixeldrain\./i.test(domain)) {
        return resolvePixeldrain;
      }
      if (/streamlyplayero\.|filemoon\.|bysekoze\./i.test(domain)) {
        return resolveStreamlyplayero;
      }
      if (/dood|d000d|d0o0d|do0od|ds2play|myvidplay/i.test(domain)) {
        return resolveDoodstream;
      }
      if (/luluvdo\.|lulustream\.|luluvid\./i.test(domain)) {
        return resolveLuluvdo;
      }
      if (/savefiles\./i.test(domain)) {
        return resolveSavefiles;
      }
      if (/veev\./i.test(domain)) {
        return resolveVeev;
      }
      return null;
    }
    function resolveEmbed(embedUrl, parentReferer, options) {
      const opts = options || {};
      const timeoutMs = opts.timeoutMs || DEFAULT_TIMEOUT_MS;
      const resolver = pickResolver(embedUrl);
      if (!resolver) {
        return Promise.resolve(null);
      }
      return withTimeout(resolver(embedUrl, parentReferer), timeoutMs);
    }
    function resolveEmbedsConcurrent2(_x47, _x48, _x49) {
      return _resolveEmbedsConcurrent.apply(this, arguments);
    }
    function _resolveEmbedsConcurrent() {
      _resolveEmbedsConcurrent = _asyncToGenerator(function* (embeds, parentReferer, options) {
        if (!Array.isArray(embeds) || embeds.length === 0) return [];
        const opts = options || {};
        const concurrency = Math.max(1, Math.min(opts.concurrency || DEFAULT_CONCURRENCY, 5));
        const timeoutMs = opts.timeoutMs || DEFAULT_TIMEOUT_MS;
        const resolved = yield runWithConcurrency(embeds, concurrency, function () {
          var _ref = _asyncToGenerator(function* (embed) {
            const result = yield resolveEmbed(embed.embedUrl, parentReferer, {
              timeoutMs
            });
            if (!result || !result.url) return null;
            return {
              embed,
              stream: result
            };
          });
          return function (_x50) {
            return _ref.apply(this, arguments);
          };
        }());
        return resolved.filter(Boolean);
      });
      return _resolveEmbedsConcurrent.apply(this, arguments);
    }
    module2.exports = {
      resolveEmbed,
      resolveEmbedsConcurrent: resolveEmbedsConcurrent2,
      pickResolver
    };
  }
});
var {
  fetchEmbeds
} = require_search();
var {
  resolveEmbedsConcurrent
} = require_resolvers();
var PROVIDER_REFERER = "https://virpe.cc/";
var RESOLVER_TIMEOUT_MS = 8e3;
var RESOLVER_CONCURRENCY = 4;
function qualityScore(quality) {
  const q = String(quality || "").toLowerCase();
  if (q.indexOf("2160") !== -1 || q.indexOf("4k") !== -1) return 2160;
  if (q.indexOf("1440") !== -1) return 1440;
  if (q.indexOf("1080") !== -1) return 1080;
  if (q.indexOf("720") !== -1) return 720;
  if (q.indexOf("480") !== -1) return 480;
  if (q.indexOf("360") !== -1) return 360;
  if (q === "hd") return 700;
  return 0;
}
function languageScore(lang) {
  const l = String(lang || "").toLowerCase();
  if (l.indexOf("lektor") !== -1) return 4;
  if (l.indexOf("napisy") !== -1) return 3;
  if (l.indexOf("dubbing") !== -1) return 2;
  if (l === "pl" || l.indexOf("pl") !== -1) return 1;
  return 0;
}
function formatNameTag(lang) {
  if (lang === "Lektor") return "PL Lektor";
  if (lang === "Dubbing") return "PL Dubbing";
  if (lang === "Napisy PL") return "Napisy PL";
  if (lang === "ENG") return "ENG";
  return "PL";
}
function sortAndFormatStreams(resolvedEntries) {
  const seenUrls = {};
  const sortable = [];
  for (let i = 0; i < resolvedEntries.length; i++) {
    const entry = resolvedEntries[i];
    if (!entry || !entry.stream || !entry.stream.url) continue;
    const url = entry.stream.url;
    if (seenUrls[url]) continue;
    seenUrls[url] = true;
    const embed = entry.embed || {};
    const quality = entry.stream.quality || embed.quality || "720p";
    const lang = embed.language || "PL";
    const hoster = embed.hoster || "Stream";
    const nameTag = formatNameTag(lang);
    sortable.push({
      _qScore: qualityScore(quality),
      _lScore: languageScore(lang),
      item: {
        name: `Virpe [${nameTag}]`,
        title: `${quality} \u2022 ${hoster} \u2022 ${lang}`,
        url,
        quality,
        headers: entry.stream.headers || {}
      }
    });
  }
  sortable.sort(function (a, b) {
    if (b._qScore !== a._qScore) return b._qScore - a._qScore;
    return b._lScore - a._lScore;
  });
  return sortable.map(function (entry) {
    return entry.item;
  });
}
function getStreams(_x51, _x52, _x53, _x54) {
  return _getStreams.apply(this, arguments);
}
function _getStreams() {
  _getStreams = _asyncToGenerator(function* (tmdbId, mediaType, season, episode) {
    try {
      const embeds = yield fetchEmbeds(tmdbId, mediaType, season, episode);
      if (!Array.isArray(embeds) || embeds.length === 0) {
        return [];
      }
      const referer = embeds[0] && embeds[0].pageReferer || PROVIDER_REFERER;
      const resolved = yield resolveEmbedsConcurrent(embeds, referer, {
        concurrency: RESOLVER_CONCURRENCY,
        timeoutMs: RESOLVER_TIMEOUT_MS
      });
      return sortAndFormatStreams(resolved);
    } catch (e) {
      return [];
    }
  });
  return _getStreams.apply(this, arguments);
}
module.exports = {
  getStreams
};
