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
var EMAC_SEARCH_API = "https://api.arte.tv/api/emac/v4/pl/web/pages/SEARCH/";
var PLAYER_API_BASE = "https://api.arte.tv/api/player/v2/config";
var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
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
var NUMBER_WORDS = {
  one: "1",
  un: "1",
  une: "1",
  jeden: "1",
  jedna: "1",
  eins: "1",
  two: "2",
  deux: "2",
  dwa: "2",
  dwie: "2",
  zwei: "2",
  three: "3",
  trois: "3",
  trzy: "3",
  drei: "3",
  four: "4",
  quatre: "4",
  cztery: "4",
  vier: "4",
  five: "5",
  cinq: "5",
  piec: "5",
  funf: "5"
};
function normalizeText(str) {
  return String(str || "").replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
    return POLISH_CHAR_MAP[ch] || ch;
  }).toLowerCase().replace(/['"`’„”«»]/g, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").map(function (w) {
    return NUMBER_WORDS[w] || w;
  }).join(" ");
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
        "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.7",
        Accept: "application/json"
      },
      redirect: "follow"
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
function searchArtePl(_x13) {
  return _searchArtePl.apply(this, arguments);
}
function _searchArtePl() {
  _searchArtePl = _asyncToGenerator(function* (query) {
    const data = yield fetchJson(`${EMAC_SEARCH_API}?query=${encodeURIComponent(query)}`);
    if (!data || !Array.isArray(data.zones)) return [];
    const searchZones = data.zones.filter(function (z) {
      return z && /search/i.test(String(z.code || ""));
    });
    const results = [];
    const seen = {};
    for (let i = 0; i < searchZones.length; i++) {
      const items = searchZones[i] && searchZones[i].content && searchZones[i].content.data;
      if (!Array.isArray(items)) continue;
      for (let j = 0; j < items.length; j++) {
        const item = items[j];
        if (!item || !item.programId || !item.title) continue;
        if (!/^\d{6}-\d{3}-[A-Z]$/.test(item.programId)) continue;
        if (seen[item.programId]) continue;
        seen[item.programId] = true;
        results.push({
          programId: item.programId,
          title: String(item.title),
          normTitle: normalizeText(item.title),
          kind: item.kind && item.kind.code || ""
        });
      }
    }
    return results;
  });
  return _searchArtePl.apply(this, arguments);
}
function matchesArteTitle(normCandidate, targetTitles, mediaType, episode) {
  let matched = false;
  for (let i = 0; i < targetTitles.length; i++) {
    const t = targetTitles[i];
    if (!t || t.length < 3) continue;
    if (normCandidate === t) {
      matched = true;
      break;
    }
    if ((normCandidate.indexOf(`${t} `) === 0 || normCandidate.indexOf(` ${t}`) !== -1) && (t.length >= 6 || normCandidate.length <= t.length + 10)) {
      matched = true;
      break;
    }
  }
  if (!matched) return false;
  if (mediaType === "tv" && episode) {
    const eNum = parseInt(episode, 10);
    if (eNum > 0) {
      const epRe = new RegExp(`(?:^|\\s)${eNum}(?:\\s|$)`);
      if (!epRe.test(normCandidate)) return false;
    }
  }
  return true;
}
function pickBestArteStream(streams) {
  if (!Array.isArray(streams) || streams.length === 0) return null;
  const hlsStreams = streams.filter(function (s) {
    return s && typeof s.url === "string" && /^https?:\/\//i.test(s.url) && /hls/i.test(String(s.protocol || ""));
  });
  const pool = hlsStreams.length > 0 ? hlsStreams : streams;
  const plStream = pool.find(function (s) {
    const versions = Array.isArray(s.versions) ? s.versions : [];
    return versions.some(function (v) {
      return /polsk|stpl|\bpl\b/i.test(String(v && (v.label || v.code || v.eStat && v.eStat.ml5) || ""));
    });
  });
  return plStream || pool[0] || null;
}
function verifyMultilingualMatch(_x14, _x15, _x16, _x17) {
  return _verifyMultilingualMatch.apply(this, arguments);
}
function _verifyMultilingualMatch() {
  _verifyMultilingualMatch = _asyncToGenerator(function* (candidate, targetTitles, mediaType, episode) {
    if (matchesArteTitle(candidate.normTitle, targetTitles, mediaType, episode)) {
      return true;
    }
    const altLangs = ["en", "fr", "de"];
    for (let i = 0; i < altLangs.length; i++) {
      const cfg = yield fetchJson(`${PLAYER_API_BASE}/${altLangs[i]}/${encodeURIComponent(candidate.programId)}`);
      const title = cfg && cfg.data && cfg.data.attributes && cfg.data.attributes.metadata && cfg.data.attributes.metadata.title;
      if (title && matchesArteTitle(normalizeText(title), targetTitles, mediaType, episode)) {
        return true;
      }
    }
    return false;
  });
  return _verifyMultilingualMatch.apply(this, arguments);
}
function getStreams(_x18, _x19, _x20, _x21) {
  return _getStreams.apply(this, arguments);
}
function _getStreams() {
  _getStreams = _asyncToGenerator(function* (tmdbId, mediaType, season, episode) {
    try {
      const normalizedType = mediaType === "movie" ? "movie" : "tv";
      const meta = yield getTmdbMeta(tmdbId, normalizedType);
      const queries = [];
      const targetTitles = [];
      const rawTitles = [meta.plTitle, meta.originalTitle, meta.altTitle];
      for (let i = 0; i < rawTitles.length; i++) {
        const q = rawTitles[i];
        if (!q) continue;
        const norm = normalizeText(q);
        if (norm && targetTitles.indexOf(norm) === -1) {
          targetTitles.push(norm);
          queries.push(q);
        }
      }
      if (queries.length === 0) return [];
      const rawCandidates = [];
      const seenIds = {};
      for (let i = 0; i < queries.length && rawCandidates.length < 4; i++) {
        const hits = yield searchArtePl(queries[i]);
        for (let j = 0; j < hits.length && rawCandidates.length < 4; j++) {
          const h = hits[j];
          if (seenIds[h.programId]) continue;
          seenIds[h.programId] = true;
          rawCandidates.push(h);
        }
      }
      if (rawCandidates.length === 0) return [];
      const verified = [];
      for (let i = 0; i < Math.min(rawCandidates.length, 3) && verified.length < 2; i++) {
        const ok = yield verifyMultilingualMatch(rawCandidates[i], targetTitles, normalizedType, episode);
        if (ok) verified.push(rawCandidates[i]);
      }
      if (verified.length === 0) return [];
      const out = [];
      for (let i = 0; i < verified.length; i++) {
        const cfg = yield fetchJson(`${PLAYER_API_BASE}/pl/${encodeURIComponent(verified[i].programId)}`);
        const attrs = cfg && cfg.data && cfg.data.attributes;
        if (!attrs || !Array.isArray(attrs.streams) || attrs.streams.length === 0) continue;
        const chosen = pickBestArteStream(attrs.streams);
        if (!chosen || !chosen.url) continue;
        out.push({
          name: "ARTE.tv [Napisy PL]",
          title: "1080p \u2022 ARTE.tv \u2022 Napisy PL",
          url: chosen.url,
          quality: "1080p",
          headers: {
            "User-Agent": USER_AGENT,
            Referer: "https://www.arte.tv/"
          }
        });
      }
      return out;
    } catch (e) {
      return [];
    }
  });
  return _getStreams.apply(this, arguments);
}
module.exports = {
  getStreams
};
