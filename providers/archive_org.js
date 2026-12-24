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
    function fetchJson2(_x, _x2, _x3) {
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
        const data = yield fetchJson2(url, null, 7e3);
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
        const results = yield Promise.all([fetchJson2(plUrl, null, 7e3), fetchJson2(enUrl, null, 7e3)]);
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
        const data = yield fetchJson2(url, {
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
    function getTmdbMeta2(_x1, _x10, _x11) {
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
      getTmdbMeta: getTmdbMeta2,
      extractYear
    };
  }
});
var {
  getTmdbMeta
} = require_tmdb();
var ARCHIVE_BASE = "https://archive.org";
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
function normalizeText(str) {
  return String(str || "").replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
    return POLISH_CHAR_MAP[ch] || ch;
  }).toLowerCase().replace(/['"`’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
function fetchJson(_x12) {
  return _fetchJson2.apply(this, arguments);
}
function _fetchJson2() {
  _fetchJson2 = _asyncToGenerator(function* (url) {
    const opts = {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json"
      }
    };
    let timer = null;
    if (typeof AbortController !== "undefined") {
      const ctrl = new AbortController();
      opts.signal = ctrl.signal;
      timer = setTimeout(function () {
        ctrl.abort();
      }, 8e3);
    }
    try {
      const res = yield fetch(url, opts);
      if (!res.ok) return null;
      return yield res.json();
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  });
  return _fetchJson2.apply(this, arguments);
}
function qualityScore(q) {
  const s = String(q || "").toLowerCase();
  if (s.indexOf("2160") !== -1) return 2160;
  if (s.indexOf("1080") !== -1) return 1080;
  if (s.indexOf("720") !== -1) return 720;
  if (s.indexOf("480") !== -1) return 480;
  return 360;
}
function detectFileQuality(file, identifier) {
  const height = parseInt(file.height, 10);
  if (height >= 2e3) return "2160p";
  if (height >= 1e3) return "1080p";
  if (height >= 680) return "720p";
  if (height >= 440) return "480p";
  const combined = `${file.name || ""} ${identifier || ""}`;
  const m = combined.match(/(2160p|4k|1080p|720p|480p|360p)/i);
  if (m) {
    const v = m[1].toLowerCase();
    return v === "4k" ? "2160p" : v;
  }
  return "480p";
}
function matchesArchiveDoc(doc, targetTitles, targetYear) {
  if (!doc || !doc.identifier || !doc.title) return false;
  const norm = normalizeText(doc.title);
  if (/\b(trailer|teaser|preview|promo|review|soundtrack|commentary|clip|rifftrax|mst3k)\b/i.test(norm)) {
    return false;
  }
  if (/trailer|teaser|promo/i.test(String(doc.identifier))) {
    return false;
  }
  let titleOk = false;
  for (let i = 0; i < targetTitles.length; i++) {
    const t = targetTitles[i];
    if (!t || t.length < 3) continue;
    if (norm === t || norm === `${t} ${targetYear || ""}`.trim()) {
      titleOk = true;
      break;
    }
    if (norm.indexOf(`${t} `) === 0 && /^(19\d{2}|20\d{2}|hd|1080p|720p|4k|full|restored|remastered|colorized|color|colour|dvd|bluray)\b/.test(norm.slice(t.length + 1))) {
      titleOk = true;
      break;
    }
  }
  if (!titleOk) return false;
  if (targetYear && doc.year) {
    const yMatch = String(doc.year).match(/(\d{4})/);
    if (yMatch && Math.abs(parseInt(yMatch[1], 10) - Number(targetYear)) > 2) {
      return false;
    }
  }
  return true;
}
function encodePathSegments(fileName) {
  return String(fileName || "").split("/").map(function (seg) {
    return encodeURIComponent(seg);
  }).join("/");
}
function getStreams(_x13, _x14) {
  return _getStreams.apply(this, arguments);
}
function _getStreams() {
  _getStreams = _asyncToGenerator(function* (tmdbId, mediaType) {
    try {
      if (mediaType !== "movie") return [];
      const meta = yield getTmdbMeta(tmdbId, "movie");
      const searchTitle = meta.originalTitle || meta.plTitle;
      if (!searchTitle) return [];
      const targetTitles = [];
      [meta.originalTitle, meta.plTitle, meta.altTitle].forEach(function (t) {
        const n = normalizeText(t);
        if (n && targetTitles.indexOf(n) === -1) targetTitles.push(n);
      });
      const safeQuery = searchTitle.replace(/["\\]/g, " ").trim();
      const q = `title:("${safeQuery}") AND mediatype:movies`;
      const searchUrl = `${ARCHIVE_BASE}/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier,title,year,downloads&sort[]=downloads+desc&rows=10&output=json`;
      const data = yield fetchJson(searchUrl);
      const docs = data && data.response && data.response.docs;
      if (!Array.isArray(docs) || docs.length === 0) return [];
      const matchedDocs = docs.filter(function (d) {
        return matchesArchiveDoc(d, targetTitles, meta.year);
      });
      if (matchedDocs.length === 0) return [];
      const streams = [];
      const seenUrls = {};
      for (let i = 0; i < Math.min(matchedDocs.length, 2); i++) {
        const doc = matchedDocs[i];
        const metaJson = yield fetchJson(`${ARCHIVE_BASE}/metadata/${encodeURIComponent(doc.identifier)}`);
        const files = metaJson && metaJson.files;
        if (!Array.isArray(files)) continue;
        const mp4Files = files.filter(function (f) {
          if (!f || typeof f.name !== "string") return false;
          if (!/\.mp4$/i.test(f.name)) return false;
          if (/trailer|sample|clip/i.test(f.name)) return false;
          const sizeBytes = parseInt(f.size, 10) || 0;
          return sizeBytes >= 50 * 1024 * 1024;
        });
        if (mp4Files.length === 0) continue;
        mp4Files.sort(function (a, b) {
          const qa = qualityScore(detectFileQuality(a, doc.identifier));
          const qb = qualityScore(detectFileQuality(b, doc.identifier));
          if (qb !== qa) return qb - qa;
          return (parseInt(b.size, 10) || 0) - (parseInt(a.size, 10) || 0);
        });
        const bestFile = mp4Files[0];
        const quality = detectFileQuality(bestFile, doc.identifier);
        const url = `${ARCHIVE_BASE}/download/${encodeURIComponent(doc.identifier)}/${encodePathSegments(bestFile.name)}`;
        if (seenUrls[url]) continue;
        seenUrls[url] = true;
        streams.push({
          name: "Archive.org [Public Domain]",
          title: `${quality} \u2022 Archive.org \u2022 EN`,
          url,
          quality,
          headers: {
            "User-Agent": USER_AGENT,
            Referer: `${ARCHIVE_BASE}/`
          }
        });
      }
      streams.sort(function (a, b) {
        return qualityScore(b.quality) - qualityScore(a.quality);
      });
      return streams;
    } catch (e) {
      return [];
    }
  });
  return _getStreams.apply(this, arguments);
}
module.exports = {
  getStreams
};
