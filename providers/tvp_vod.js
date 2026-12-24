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
var API_BASE = "https://vod.tvp.pl/api/products";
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
        Accept: "application/json",
        Referer: "https://vod.tvp.pl/"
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
function fetchText(_x13) {
  return _fetchText.apply(this, arguments);
}
function _fetchText() {
  _fetchText = _asyncToGenerator(function* (url) {
    const opts = {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Referer: "https://vod.tvp.pl/"
      }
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
      const res = yield fetch(url, opts);
      if (!res.ok) return null;
      return yield res.text();
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  });
  return _fetchText.apply(this, arguments);
}
function pickBestTvpItem(items, targetTitles, targetYear) {
  if (!Array.isArray(items) || items.length === 0) return null;
  let best = null;
  let bestScore = -1;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || !item.id || !item.title) continue;
    if (item.payable === true) continue;
    const norm = normalizeText(item.title);
    let score = -1;
    for (let j = 0; j < targetTitles.length; j++) {
      const t = targetTitles[j];
      if (!t) continue;
      if (norm === t) {
        score = Math.max(score, 100);
      } else if (norm.indexOf(`${t} `) === 0 && norm.length <= t.length + 12) {
        score = Math.max(score, 60);
      }
    }
    if (score < 0) continue;
    if (targetYear && item.year) {
      const diff = Math.abs(Number(item.year) - Number(targetYear));
      if (diff === 0) score += 25;else if (diff === 1) score += 10;else continue;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}
function detectQualityFromHls(m3u8Text, uhdFlag) {
  if (uhdFlag) return "2160p";
  if (typeof m3u8Text !== "string") return "1080p";
  const heights = [];
  const re = /RESOLUTION=\d+x(\d+)/gi;
  let m;
  while ((m = re.exec(m3u8Text)) !== null) {
    heights.push(parseInt(m[1], 10));
  }
  if (heights.length === 0) return "720p";
  const maxH = Math.max.apply(null, heights);
  if (maxH >= 2e3) return "2160p";
  if (maxH >= 1e3) return "1080p";
  if (maxH >= 680) return "720p";
  if (maxH >= 440) return "480p";
  return "360p";
}
function resolveTvpPlaylist(_x14, _x15) {
  return _resolveTvpPlaylist.apply(this, arguments);
}
function _resolveTvpPlaylist() {
  _resolveTvpPlaylist = _asyncToGenerator(function* (productId, uhdFlag) {
    const playlist = yield fetchJson(`${API_BASE}/${encodeURIComponent(productId)}/videos/playlist?platform=BROWSER&videoType=MOVIE`);
    if (!playlist || playlist.code || playlist.drm) return null;
    const hlsList = playlist.sources && playlist.sources.HLS;
    if (!Array.isArray(hlsList) || hlsList.length === 0 || !hlsList[0].src) {
      return null;
    }
    const hlsUrl = hlsList[0].src;
    const m3u8Text = yield fetchText(hlsUrl);
    if (!m3u8Text || m3u8Text.indexOf("#EXTM3U") === -1) return null;
    if (/EXT-X-KEY|SAMPLE-AES|widevine|fairplay/i.test(m3u8Text)) {
      return null;
    }
    const quality = detectQualityFromHls(m3u8Text, uhdFlag);
    return {
      name: "TVP VOD [PL]",
      title: `${quality} \u2022 TVP VOD \u2022 PL`,
      url: hlsUrl,
      quality,
      headers: {
        "User-Agent": USER_AGENT,
        Referer: "https://vod.tvp.pl/"
      }
    };
  });
  return _resolveTvpPlaylist.apply(this, arguments);
}
function getStreams(_x16, _x17, _x18, _x19) {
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
      if (normalizedType === "movie") {
        let matched = null;
        for (let i = 0; i < queries.length; i++) {
          const res = yield fetchJson(`${API_BASE}/vods/search/VOD?keyword=${encodeURIComponent(queries[i])}&lang=pl&platform=BROWSER`);
          matched = pickBestTvpItem(res && res.items, targetTitles, meta.year);
          if (matched) break;
        }
        if (!matched) return [];
        const stream2 = yield resolveTvpPlaylist(matched.id, Boolean(matched.uhd));
        return stream2 ? [stream2] : [];
      }
      const sNum = parseInt(season, 10);
      const eNum = parseInt(episode, 10);
      if (!sNum || !eNum || sNum < 1 || eNum < 1) return [];
      let matchedSerial = null;
      for (let i = 0; i < queries.length; i++) {
        const res = yield fetchJson(`${API_BASE}/vods/search/SERIAL?keyword=${encodeURIComponent(queries[i])}&lang=pl&platform=BROWSER`);
        matchedSerial = pickBestTvpItem(res && res.items, targetTitles, meta.year);
        if (matchedSerial) break;
      }
      if (!matchedSerial) return [];
      const seasons = yield fetchJson(`${API_BASE}/vods/serials/${matchedSerial.id}/seasons?lang=pl&platform=BROWSER`);
      if (!Array.isArray(seasons) || seasons.length === 0) return [];
      const seasonObj = seasons.find(function (s) {
        return Number(s.number) === sNum;
      });
      if (!seasonObj || !seasonObj.id) return [];
      const episodes = yield fetchJson(`${API_BASE}/vods/serials/${matchedSerial.id}/seasons/${seasonObj.id}/episodes?lang=pl&platform=BROWSER`);
      if (!Array.isArray(episodes) || episodes.length === 0) return [];
      const sortedEps = episodes.slice().sort(function (a, b) {
        return Number(a.number || 0) - Number(b.number || 0);
      });
      let epObj = sortedEps.find(function (ep) {
        return Number(ep.number) === eNum;
      });
      if (!epObj && sortedEps.length >= eNum && Number(sortedEps[0].number) > 1) {
        epObj = sortedEps[eNum - 1];
      }
      if (!epObj || !epObj.id || epObj.payable === true) return [];
      const stream = yield resolveTvpPlaylist(epObj.id, Boolean(epObj.uhd));
      return stream ? [stream] : [];
    } catch (e) {
      return [];
    }
  });
  return _getStreams.apply(this, arguments);
}
module.exports = {
  getStreams
};
